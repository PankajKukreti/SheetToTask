import type { SimpleTaskRow } from '../types';
import { splitTitleAndDetail } from './taskText';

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
  const t = text.replace(/^﻿/, '');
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

/** Accepts 2026-12-31, 31-12-2026, 31/12/2026, 31.12.2026 (day first, as used in India/UK). */
function normalizeDate(raw: string): string | null {
  const v = raw.trim();
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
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
  if (iDate < 0 || iTask < 0) return [];

  const out: ImportedTask[] = [];
  rows.slice(1).forEach((r) => {
    const date = normalizeDate(r[iDate] || '');
    const title = (r[iTask] || '').trim();
    if (!date || !title) return;
    const notes = iNotes >= 0 && iNotes !== iTask ? (r[iNotes] || '').trim() : '';
    const doneRaw = iDone >= 0 ? (r[iDone] || '').trim().toLowerCase() : '';
    out.push({
      date,
      done: ['true', 'yes', 'y', '1', 'done', 'completed', '✓', 'x'].includes(doneRaw),
      tag: iTag >= 0 && r[iTag]?.trim() ? r[iTag].trim() : undefined,
      text: notes ? `${title}\n${notes}` : title,
    });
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
    // UTC time: show it in the user's own time zone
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
  // Unfold wrapped lines (a line starting with a space continues the previous one)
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
