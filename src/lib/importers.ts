import type { SimpleTaskRow } from '../types';
import { repeatDate, repeatPlan } from './dates';
import { splitTitleAndDetail } from './taskText';
import { parseChecklistCell } from './checklist';

// Turns a .csv or .ics (calendar export) file into tasks.
// Nothing leaves the browser: the file is read on the user's device.

export type ImportedTask = Omit<SimpleTaskRow, 'id' | 'order'>;

/** Same date + same title (ignoring case/spaces) counts as a duplicate. */
export function dedupeKey(t: { date: string; text: string }): string {
  return t.date + '|' + splitTitleAndDetail(t.text).title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function parseImportFile(name: string, content: string): ImportedTask[] {
  const looksLikeIcs = /\.ics$/i.test(name) || content.includes('BEGIN:VCALENDAR');
  return looksLikeIcs ? parseIcs(content) : parseCsv(content);
}

// ---------- CSV ----------

function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inQuotes) {
      if (ch === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const MONTHS_SHORT: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

/** Accepts 2026-12-31, 31-12-2026, 31/12/2026, 31.12.2026, and Excel's 31-Dec-2026 / 31-Dec-26. */
function normalizeDate(raw: string): string | null {
  const v = raw.trim();
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})/);
  if (m) {
    const mo = MONTHS_SHORT[m[2].toLowerCase()];
    if (mo) {
      const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${yr}-${mo}-${m[1].padStart(2, '0')}`;
    }
  }
  return null;
}

interface ParsedRepeat {
  repeatEvery: number;
  repeatIndex?: number;
  repeatTotal?: number;
  sourceId?: string;
  hasSlash: boolean;
}

/** Parses SheetToTask's Repeat column (current "#id" exports, older exports, and plain Excel labels). */
function parseRepeatCell(raw: string): ParsedRepeat | null {
  const s = raw.trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (low === 'one-time' || low === 'one time' || low === 'none' || low === 'no' || low === "doesn't repeat") {
    return null;
  }
  const idMatch = s.match(/#([^\s,]+)\s*$/);
  const sourceId = idMatch ? idMatch[1] : undefined;
  const withoutId = idMatch ? s.slice(0, idMatch.index).trim() : s;
  const countMatch = withoutId.match(/(\d+)\s*\/\s*(\d+)/);
  const repeatIndex = countMatch ? Math.max(1, parseInt(countMatch[1], 10)) : undefined;
  const repeatTotal = countMatch ? Math.max(repeatIndex || 1, parseInt(countMatch[2], 10)) : undefined;
  const body = withoutId.toLowerCase();
  let repeatEvery: number | null = null;
  if (/\b(daily|every\s*day)\b/.test(body)) repeatEvery = 0;
  else if (/\b(weekly|every\s*week|week)\b/.test(body)) repeatEvery = 7;
  else if (/\b(every\s*3\s*months?|quarterly|3\s*months?)\b/.test(body)) repeatEvery = 3;
  else if (/\b(yearly|annual|every\s*year)\b/.test(body)) repeatEvery = 12;
  else if (/\b(monthly|every\s*month|month)\b/.test(body)) repeatEvery = 1;
  else if (countMatch) {
    repeatEvery = repeatTotal === 4 ? 3 : repeatTotal === 5 ? 12 : 1;
  } else if (body.includes('repeat')) {
    repeatEvery = 1;
  }
  if (repeatEvery === null) return null;
  return { repeatEvery, repeatIndex, repeatTotal, sourceId, hasSlash: !!countMatch };
}

function parseCsv(content: string): ImportedTask[] {
  const rows = splitCsv(content);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const find = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const iDate = find('date', 'due');
  const iDone = find('done', 'completed', 'status');
  const iTag = find('tag', 'category', 'label');
  const iTask = find('task', 'title', 'name', 'subject');
  const iNotes = find('notes', 'detail', 'description');
  const iRepeat = find('repeat', 'recurrence', 'frequency');
  const iChecklist = find('checklist', 'subtasks', 'items');
  const iNote = head.findIndex((h, idx) => idx !== iNotes && (h === 'note' || h === 'outcome' || h === 'result'));
  if (iDate < 0 || iTask < 0) return [];

  const batch = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const groupIds = new Map<string, string>();
  const groupEntries = new Map<string, Array<{ row: ImportedTask; rep: ParsedRepeat }>>();
  let groupSeq = 0;

  const out: ImportedTask[] = [];
  rows.slice(1).forEach((r) => {
    const date = normalizeDate(r[iDate] || '');
    const title = (r[iTask] || '').trim();
    if (!date || !title) return;
    const notes = iNotes >= 0 && iNotes !== iTask ? (r[iNotes] || '').trim() : '';
    const note = iNote >= 0 ? (r[iNote] || '').trim() : '';
    const checklist = iChecklist >= 0 ? parseChecklistCell(r[iChecklist] || '') : [];
    const doneRaw = iDone >= 0 ? (r[iDone] || '').trim().toLowerCase() : '';
    const text = notes ? `${title}\n${notes}` : title;
    const task: ImportedTask = {
      date,
      done: ['true', 'yes', 'y', '1', 'done', 'completed', '✓', 'x'].includes(doneRaw),
      tag: iTag >= 0 && r[iTag]?.trim() ? r[iTag].trim() : undefined,
      text,
      ...(checklist.length > 0 ? { checklist } : {}),
      ...(note ? { note } : {}),
    };

    const rep = iRepeat >= 0 ? parseRepeatCell(r[iRepeat] || '') : null;
    if (rep) {
      const groupKey = rep.sourceId
        ? `id:${rep.sourceId}`
        : `legacy:${splitTitleAndDetail(text).title.trim().toLowerCase()}|${rep.repeatEvery}|${rep.repeatTotal ?? ''}`;
      let repeatId = groupIds.get(groupKey);
      if (!repeatId) {
        groupSeq += 1;
        repeatId = `i-r-${batch}-${groupSeq}`;
        groupIds.set(groupKey, repeatId);
      }
      task.repeatId = repeatId;
      task.repeatEvery = rep.repeatEvery;
      if (rep.repeatIndex !== undefined) task.repeatIndex = rep.repeatIndex;
      if (rep.repeatTotal !== undefined) task.repeatTotal = rep.repeatTotal;
      const list = groupEntries.get(repeatId) || [];
      list.push({ row: task, rep });
      groupEntries.set(repeatId, list);
    }

    out.push(task);
  });

  groupEntries.forEach((items, repeatId) => {
    items.sort((a, b) => a.row.date.localeCompare(b.row.date));
    const totalInGroup = items.length;
    items.forEach(({ row, rep }, idx) => {
      if (row.repeatIndex === undefined) row.repeatIndex = idx + 1;
      if (row.repeatTotal === undefined) {
        row.repeatTotal = rep.repeatEvery === 0 ? totalInGroup : Math.max(totalInGroup, row.repeatIndex);
      }
    });

    const only = items[0];
    if (totalInGroup === 1 && !only.rep.hasSlash && !only.rep.sourceId && only.rep.repeatEvery > 0) {
      const plan = repeatPlan(only.rep.repeatEvery);
      only.row.repeatIndex = 1;
      only.row.repeatTotal = plan.count;
      for (let i = 1; i < plan.count; i++) {
        out.push({
          date: repeatDate(only.row.date, only.rep.repeatEvery, i),
          done: false,
          tag: only.row.tag,
          text: only.row.text,
          repeatId,
          repeatEvery: only.rep.repeatEvery,
          repeatIndex: i + 1,
          repeatTotal: plan.count,
        });
      }
    }
  });

  return out;
}

// ---------- ICS (Google Calendar / Outlook / Apple Calendar export) ----------

function unescapeIcs(v: string): string {
  return v.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function icsDate(value: string, params: string): { date: string; time: string } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  if (!m[4] || /VALUE=DATE(?!-)/.test(params)) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  if (m[7] === 'Z') {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}

function parseIcs(content: string): ImportedTask[] {
  const lines = content.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: ImportedTask[] = [];
  let ev: Record<string, { value: string; params: string }> | null = null;

  lines.forEach((line) => {
    if (line === 'BEGIN:VEVENT') {
      ev = {};
      return;
    }
    if (line === 'END:VEVENT') {
      if (ev) {
        const start = ev.DTSTART && icsDate(ev.DTSTART.value, ev.DTSTART.params);
        const summary = ev.SUMMARY ? unescapeIcs(ev.SUMMARY.value).trim() : '';
        if (start && summary && ev.STATUS?.value !== 'CANCELLED') {
          const extra = [
            ev.LOCATION ? unescapeIcs(ev.LOCATION.value).trim() : '',
            ev.URL ? ev.URL.value.trim() : '',
            ev.DESCRIPTION ? unescapeIcs(ev.DESCRIPTION.value).trim() : '',
          ].filter(Boolean);
          const title = start.time ? `${start.time} ${summary}` : summary;
          out.push({ date: start.date, done: false, tag: 'Calendar', text: [title, ...extra].join('\n') });
        }
      }
      ev = null;
      return;
    }
    if (!ev) return;
    const colon = line.indexOf(':');
    if (colon < 0) return;
    const [name, ...params] = line.slice(0, colon).split(';');
    ev[name.toUpperCase()] = { value: line.slice(colon + 1), params: params.join(';') };
  });
  return out;
}
