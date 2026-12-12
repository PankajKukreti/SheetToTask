import type { SimpleTaskRow } from '../types';
import { splitTitleAndDetail } from '../lib/taskText';
import { isDailyRepeat } from '../lib/dates';

// Simple monthly report: done vs open, overdue, and where time goes by tag.
interface TaskReportProps {
  tasks: SimpleTaskRow[];
  month: string; // YYYY-MM
  today: string; // YYYY-MM-DD
  colorFor: (tag?: string) => string; // returns a CSS variable name like --c1
}

export function TaskReport({ tasks, month, today, colorFor }: TaskReportProps) {
  const monthTasks = tasks.filter((t) => t.date.slice(0, 7) === month);
  const monthName = new Date(month + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  if (monthTasks.length === 0) {
    return (
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-10 text-center text-sm text-[var(--mut)]">
        No tasks in {monthName} yet — use the arrows above to see another month.
      </section>
    );
  }

  const done = monthTasks.filter((t) => t.done).length;
  const open = monthTasks.length - done;
  const overdue = monthTasks.filter((t) => !t.done && t.date < today && !isDailyRepeat(t)).length;
  const notes = monthTasks.filter((t) => t.note).sort((a, b) => b.date.localeCompare(a.date));
  const donePct = Math.round((done / monthTasks.length) * 100);

  // Group by tag, biggest first
  const byTag = new Map<string, { total: number; done: number }>();
  monthTasks.forEach((t) => {
    const key = t.tag || 'No tag';
    const row = byTag.get(key) || { total: 0, done: 0 };
    row.total += 1;
    if (t.done) row.done += 1;
    byTag.set(key, row);
  });
  const tagRows = [...byTag.entries()].sort((a, b) => b[1].total - a[1].total);

  // Donut slices with conic-gradient
  let start = 0;
  const slices = tagRows.map(([tag, r]) => {
    const end = start + (r.total / monthTasks.length) * 360;
    const part = `var(${colorFor(tag === 'No tag' ? undefined : tag)}) ${start}deg ${end}deg`;
    start = end;
    return part;
  });

  const stats = [
    { label: 'Done', value: done, note: `${donePct}% of the month`, color: 'var(--ok)' },
    { label: 'Still open', value: open, note: open === 1 ? '1 task left' : `${open} tasks left`, color: 'var(--fg)' },
    ...(overdue > 0 ? [{ label: 'Overdue', value: overdue, note: 'from earlier days', color: 'var(--bad)' }] : []),
  ];

  return (
    <section className="grid gap-4">
      <h2 className="text-lg font-semibold text-[var(--fg)]">
        {monthName}: {done} of {monthTasks.length} tasks done
      </h2>

      {/* Big numbers */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <div className="text-xs text-[var(--mut)]">{s.label}</div>
            <div className="text-3xl font-semibold tabular-nums" style={{ color: s.color }}>
              {s.value}
            </div>
            <div className="text-xs text-[var(--mut)]">{s.note}</div>
          </div>
        ))}
      </div>

      {/* Where the tasks go: donut + per-tag bars */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] items-center">
        <div className="relative w-44 h-44 mx-auto">
          <div className="w-full h-full rounded-full" style={{ background: `conic-gradient(${slices.join(', ')})` }} />
          <div className="absolute inset-7 rounded-full bg-[var(--panel)] flex flex-col items-center justify-center">
            <span className="text-2xl font-semibold tabular-nums text-[var(--fg)]">{monthTasks.length}</span>
            <span className="text-xs text-[var(--mut)]">tasks</span>
          </div>
        </div>

        <div className="grid gap-3">
          <div className="text-xs font-medium text-[var(--mut)]">By tag · done out of total</div>
          {tagRows.map(([tag, r]) => {
            const cVar = colorFor(tag === 'No tag' ? undefined : tag);
            return (
              <div key={tag} className="grid gap-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 text-[var(--fg)]">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: `var(${cVar})` }} />
                    {tag}
                  </span>
                  <span className="tabular-nums text-[var(--mut)]">
                    {r.done}/{r.total}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(r.done / r.total) * 100}%`, backgroundColor: `var(${cVar})`, minWidth: r.done ? 6 : 0 }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notes this month: what happened with each task */}
      {notes.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-2">
          <div className="text-xs font-medium text-[var(--mut)]">Notes this month ({notes.length})</div>
          {notes.map((t) => (
            <div key={t.id} className="grid gap-0.5 border-t border-[var(--line)] pt-2 first-of-type:border-t-0 first-of-type:pt-0">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="tabular-nums text-xs text-[var(--mut)]">{t.date.slice(8)}/{t.date.slice(5, 7)}</span>
                <span className={t.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'}>{splitTitleAndDetail(t.text).title}</span>
                <span className={`text-xs ${t.done ? 'text-[var(--ok)]' : 'text-[var(--mut)]'}`}>{t.done ? '✓ Done' : 'Open'}</span>
              </div>
              <div className="text-sm text-[var(--fg)]/85">📝 {t.note}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
