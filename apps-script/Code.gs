// SheetToTask v53 — DIY Google Sheet Backend (MIT License)
// Setup:
// 1. Open any Google Sheet -> Extensions -> Apps Script -> paste this file as Code.gs.
// 2. Click Deploy -> New deployment -> Web app:
//      Execute as: Me
//      Who has access: Anyone (optional: add SYNC_TOKEN in Project Settings -> Script Properties)
// 3. Copy the Web App URL (https://script.google.com/macros/s/.../exec) and paste it in SheetToTask -> Connect Sheet.

const SHEET_NAME = 'Tasks';
const HEADERS = [
  'Date',
  'Done',
  'Tag',
  'Task & Detail',
  'Repeat',
  'Note',
  'Checklist',
  'Pinned',
  'ID',
  'MetaJson',
  'UpdatedAt',
];

function doGet() {
  return jsonOut_({
    ok: true,
    app: 'SheetToTask',
    version: 'v53',
    hint: 'POST { action: "load" | "save" } as text/plain from SheetToTask.',
  });
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const props = PropertiesService.getScriptProperties();
    const expectedToken = (props.getProperty('SYNC_TOKEN') || '').trim();
    if (expectedToken && String(body.token || '').trim() !== expectedToken) {
      return jsonOut_({ ok: false, error: 'Wrong passcode (SYNC_TOKEN).' });
    }

    const action = String(body.action || 'load');
    if (action === 'load') {
      const rev = Number(props.getProperty('REV') || '0');
      return jsonOut_({ ok: true, rev: rev, tasks: readTasksFromSheet_() });
    }
    if (action === 'save') {
      const list = Array.isArray(body.tasks) ? body.tasks : [];
      const res = writeTasksToSheet_(list);
      return jsonOut_({ ok: true, rev: res.rev, count: res.count });
    }
    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function ensureSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.setColumnWidth(1, 110);
    sh.setColumnWidth(2, 70);
    sh.setColumnWidth(3, 110);
    sh.setColumnWidth(4, 300);
    sh.setColumnWidth(5, 130);
    sh.setColumnWidth(6, 240);
    sh.setColumnWidth(7, 260);
    sh.setColumnWidth(8, 70);
    sh.setColumnWidth(9, 160);
    sh.setColumnWidth(10, 200);
    sh.setColumnWidth(11, 140);
  }
  return sh;
}

function serializeChecklist_(items) {
  if (!Array.isArray(items) || !items.length) return '';
  return items
    .map(function (i) {
      return (i.done ? '[x] ' : '[ ] ') + String(i.text || '').trim();
    })
    .join('\n');
}

function parseChecklist_(cell) {
  const str = String(cell || '').trim();
  if (!str) return [];
  return str
    .split(/\r?\n/)
    .map(function (l) {
      return l.trim();
    })
    .filter(Boolean)
    .map(function (line, idx) {
      const done = /^(\[x\]|☑|✓)/i.test(line);
      const text = line.replace(/^(\[[ xX]?\]|[○☐☑✓\-*•])\s*/, '').trim();
      return { id: 'sc-' + idx + '-' + Math.random().toString(36).slice(2, 6), text: text, done: done };
    })
    .filter(function (i) {
      return i.text.length > 0;
    });
}

function readTasksFromSheet_() {
  const sh = ensureSheet_();
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const tz = Session.getScriptTimeZone();
  const vals = sh.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    const rawDate = r[0];
    const date = rawDate instanceof Date ? Utilities.formatDate(rawDate, tz, 'yyyy-MM-dd') : String(rawDate || '').trim();
    const text = String(r[3] || '').trim();
    if (!date || !text) continue;
    let meta = {};
    try {
      meta = JSON.parse(String(r[9] || '{}') || '{}') || {};
    } catch (e) {
      meta = {};
    }
    const checklist = Array.isArray(meta.checklist) ? meta.checklist : parseChecklist_(r[6]);
    const row = {
      id: String(r[8] || meta.id || 'sh-' + (i + 2)),
      date: date,
      done: r[1] === true || String(r[1]).toUpperCase() === 'TRUE',
      tag: String(r[2] || '').trim() || undefined,
      text: text,
      order: typeof meta.order === 'number' ? meta.order : i + 1,
    };
    if (String(r[5] || '').trim()) row.note = String(r[5]).trim();
    if (r[7] === true || String(r[7]).toUpperCase() === 'TRUE') row.pinned = true;
    if (checklist.length) row.checklist = checklist;
    if (meta.repeatId) row.repeatId = meta.repeatId;
    if (meta.repeatIndex) row.repeatIndex = meta.repeatIndex;
    if (meta.repeatTotal) row.repeatTotal = meta.repeatTotal;
    if (typeof meta.repeatEvery === 'number') row.repeatEvery = meta.repeatEvery;
    if (meta.repeatEnded) row.repeatEnded = true;
    if (meta.created) row.created = meta.created;
    if (meta.link) row.link = meta.link;
    if (meta.linkPreview) row.linkPreview = meta.linkPreview;
    out.push(row);
  }
  return out;
}

function writeTasksToSheet_(tasks) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = ensureSheet_();
    const tz = Session.getScriptTimeZone();
    const nowStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const rows = [];
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      if (!t || !t.date || !t.text) continue;
      const repLabel = t.repeatId
        ? (t.repeatEvery === 0 ? 'Daily' : t.repeatEvery === 7 ? 'Weekly' : t.repeatEvery === 3 ? 'Quarterly' : t.repeatEvery === 12 ? 'Yearly' : 'Monthly') +
          (t.repeatIndex && t.repeatTotal ? ' ' + t.repeatIndex + '/' + t.repeatTotal : '')
        : 'One-time';
      const meta = {
        id: t.id,
        order: t.order || i + 1,
        repeatId: t.repeatId,
        repeatIndex: t.repeatIndex,
        repeatTotal: t.repeatTotal,
        repeatEvery: t.repeatEvery,
        repeatEnded: t.repeatEnded,
        created: t.created,
        link: t.link,
        linkPreview: t.linkPreview,
        checklist: Array.isArray(t.checklist) && t.checklist.length ? t.checklist : undefined,
      };
      rows.push([
        String(t.date),
        Boolean(t.done),
        String(t.tag || ''),
        String(t.text),
        repLabel,
        String(t.note || ''),
        serializeChecklist_(t.checklist),
        Boolean(t.pinned),
        String(t.id || ''),
        JSON.stringify(meta).slice(0, 48000),
        nowStr,
      ]);
    }
    const maxOld = Math.max(sh.getLastRow() - 1, 0);
    if (maxOld > 0) sh.getRange(2, 1, maxOld, HEADERS.length).clearContent();
    if (rows.length > 0) {
      sh.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
      sh.getRange(2, 2, rows.length, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    }
    const rev = Date.now();
    PropertiesService.getScriptProperties().setProperty('REV', String(rev));
    return { rev: rev, count: rows.length };
  } finally {
    lock.releaseLock();
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
