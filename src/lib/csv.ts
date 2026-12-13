import type { SimpleTaskRow, SortMode } from '../types';
import { repeatPlan } from './dates';
import { serializeChecklistCell } from './checklist';

// CSV export (opens in Excel / Google Sheets) and list sorting
export function buildFourColumnCsv(rows: SimpleTaskRow[]): string {
  const esc = (v: string) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const sorted = [...rows].sort(
    (a, b) => a.date.localeCompare(b.date) || Number(a.done) - Number(b.done) || a.order - b.order
  );
  const lines = [['Date', 'Done', 'Tag', 'Task & Detail', 'Repeat', 'Note', 'Checklist'].join(',')];
  sorted.forEach((r) => {
    const repeat = r.repeatId
      ? `${repeatPlan(r.repeatEvery).short} ${r.repeatEvery === 0 ? '' : `${r.repeatIndex}/${r.repeatTotal} `}#${r.repeatId}`
      : 'One-time';
    lines.push(
      [
        esc(r.date),
        r.done ? 'TRUE' : 'FALSE',
        esc(r.tag || ''),
        esc(r.text),
        esc(repeat),
        esc(r.note || ''),
        esc(serializeChecklistCell(r.checklist)),
      ].join(',')
    );
  });
  return lines.join('\n');
}

export function sortTasksList(list: SimpleTaskRow[], sortMode: SortMode): SimpleTaskRow[] {
  const copy = [...list];
  const pinOrder = (a: SimpleTaskRow, b: SimpleTaskRow) => Number(!!b.pinned) - Number(!!a.pinned);
  if (sortMode === 'tag') {
    return copy.sort((a, b) => {
      const p = pinOrder(a, b);
      if (p) return p;
      const ta = (a.tag || 'zzzz').toLowerCase();
      const tb = (b.tag || 'zzzz').toLowerCase();
      return ta.localeCompare(tb) || a.order - b.order;
    });
  }
  if (sortMode === 'open') {
    return copy.sort((a, b) => Number(a.done) - Number(b.done) || pinOrder(a, b) || a.order - b.order);
  }
  return copy.sort((a, b) => pinOrder(a, b) || a.order - b.order);
}
