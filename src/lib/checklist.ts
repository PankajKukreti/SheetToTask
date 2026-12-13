import type { ChecklistItem } from '../types';

export function makeChecklistId(): string {
  return 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

export function parseChecklistCell(raw?: string | ChecklistItem[] | null): ChecklistItem[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => ({
        id: item.id || makeChecklistId(),
        text: String(item.text || '').trim(),
        done: Boolean(item.done),
      }))
      .filter((item) => item.text.length > 0);
  }
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parseChecklistCell(parsed);
    } catch {
      // fall through to plain line parser
    }
  }
  return str
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const done = /^(\[x\]|☑|✓|✔)/i.test(line);
      const text = line.replace(/^(\[[ xX]?\]|[○☐☑✓✔\-*•])\s*/, '').trim();
      return { id: makeChecklistId(), text, done };
    })
    .filter((item) => item.text.length > 0);
}

export function serializeChecklistCell(items?: ChecklistItem[]): string {
  if (!items || items.length === 0) return '';
  return items.map((i) => `${i.done ? '[x]' : '[ ]'} ${i.text}`).join('\n');
}

export function checklistSummary(items?: ChecklistItem[]) {
  const list = items || [];
  const total = list.length;
  const done = list.filter((i) => i.done).length;
  return { total, done, open: total - done };
}

export function resetChecklistForRepeat(items?: ChecklistItem[]): ChecklistItem[] | undefined {
  if (!items || items.length === 0) return undefined;
  return items.map((item) => ({ ...item, id: makeChecklistId(), done: false }));
}

export function formatTaskAsPlainText(title: string, checklist?: ChecklistItem[], note?: string): string {
  const lines: string[] = [];
  if (title.trim()) lines.push(title.trim());
  if (checklist && checklist.length > 0) {
    checklist.forEach((item) => {
      lines.push(`${item.done ? '☑' : '☐'} ${item.text}`);
    });
  }
  if (note && note.trim()) {
    lines.push('', note.trim());
  }
  return lines.join('\n');
}
