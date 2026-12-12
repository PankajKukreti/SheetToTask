import type { SimpleTaskRow } from '../types';
import { splitTitleAndDetail } from '../lib/taskText';
import { isDailyRepeat, repeatPlan } from '../lib/dates';

// Monthly report: done vs open, overdue, by tag, repeating tasks and notes.
// A repeating task counts as ONE task (not once per day/month).

interface TaskReportProps {
  tasks: SimpleTaskRow[];
  month: string; // YYYY-MM
  today: string; // YYYY-MM-DD
  colorFor: (tag?: string) => string; // returns a CSS variable name like --c1
  onShowTask: (task: SimpleTaskRow) => void; // jump to the task's day and highlight it
}

interface Item {
  tag?: string;
  done: boolean;
  overdue: boolean;
}

const prettyDate = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function TaskReport({ tasks, month, today, colorFor, onShowTask }: TaskReportProps) {
  const monthTasks = tasks.filter((t) => t.date.slice(0, 7) === month);
  const monthName = new Date(month + '-01T00:00:00Z').toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  if (monthTasks.length === 0) {
    return (
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-10 text-center text-sm text-[var(--mut)]">
        No tasks in {monthName} yet. Use the arrows above to see another month.
      </section>
    );
  }

  // One item per one-time task, and one item per repeating task
  const items: Item[] = [];
  const series = new Map<string, SimpleTaskRow[]>();
  monthTasks.forEach((t) => {
    if (t.repeatId) series.set(t.repeatId, [...(series.get(t.repeatId) || []), t]);
    else items.push({ tag: t.tag, done: t.done, overdue: !t.done && t.date < today });
  });
  const repeatRows = [...series.values()].map((list) => {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const upToToday = sorted.filter((t) => t.date <= today);
    const done = upToToday.length > 0 && upToToday.every((t) => t.done);
    const overdue = !isDailyRepeat(sorted[0]) && upToToday.some((t) => !t.done && t.date < today);
    items.push({ tag: sorted[0].tag, done, overdue });
    return { first: sorted[0], doneCount: sorted.filter((t) => t.done).length, total: sorted.length };
  });

  const done = items.filter((i) => i.done).length;
  const open = items.length - done;
  const overdue = items.filter((i) => i.overdue).length;
  const donePct = Math.round((done / items.length) * 100);
  const notes = monthTasks.filter((t) => t.note).sort((a, b) => b.date.localeCompare(a.date));

  // By tag, biggest first
  const byTag = new Map<string, { total: number; done: number }>();
  items.forEach((i) => {
    const key = i.tag || 'No tag';
    const row = byTag.get(key) || { total: 0, done: 0 };
    row.total += 1;
    if (i.done) row.done += 1;
    byTag.set(key, row);
  });
  const tagRows = [...byTag.entries()].sort((a, b) => b[1].total - a[1].total);

  let start = 0;
  const slices = tagRows.map(([tag, r]) => {
    const end = start + (r.total / items.length) * 360;
    const part = `var(${colorFor(tag === 'No tag' ? undefined : tag)}) ${start}deg ${end}deg`;
    start = end;
    return part;
  });

  const stats = [
    { label: 'Done', value: done, note: `${donePct}% of the month`, color: 'var(--ok)' },
    { label: 'Still open', value: open, note: open === 1 ? '1 task left' : `${open} tasks left`, color: 'var(--fg)' },
    ...(overdue > 0 ? [{ label: 'Overdue', value: overdue, note: 'from earlier days', color: 'var(--bad)' }] : []),
  ];

  const tagBadge = (tag?: string) =>
    tag ? (
      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--fg)]">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: `var(${colorFor(tag)})` }} />
        {tag}
      </span>
    ) : null;

  return (
    <section className="w-full min-w-0 max-w-full overflow-hidden flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-[var(--fg)] break-words">
        {monthName}: {done} of {items.length} tasks done
      </h2>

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

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] items-center">
        <div className="relative w-44 h-44 mx-auto">
          <div className="w-full h-full rounded-full" style={{ background: `conic-gradient(${slices.join(', ')})` }} />
          <div className="absolute inset-7 rounded-full bg-[var(--panel)] flex flex-col items-center justify-center">
            <span className="text-2xl font-semibold tabular-nums text-[var(--fg)]">{items.length}</span>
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
                  <div className="h-full rounded-full" style={{ width: `${(r.done / r.total) * 100}%`, backgroundColor: `var(${cVar})`, minWidth: r.done ? 6 : 0 }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {repeatRows.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-2">
          <div className="text-xs font-medium text-[var(--mut)]">↻ Repeating tasks ({repeatRows.length}) · counted once each above</div>
          {repeatRows.map(({ first, doneCount, total }) => (
            <div key={first.repeatId} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm border-t border-[var(--line)] pt-2 first-of-type:border-t-0 first-of-type:pt-0">
              <span className="font-medium text-[var(--fg)]">{splitTitleAndDetail(first.text).title}</span>
              {tagBadge(first.tag)}
              <span className="text-xs text-[var(--mut)]">{repeatPlan(first.repeatEvery).short}</span>
              <span className="ml-auto tabular-nums text-xs text-[var(--fg)]">
                {doneCount} of {total} done this month
              </span>
            </div>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6 grid gap-2">
          <div className="text-xs font-medium text-[var(--mut)]">Notes this month ({notes.length}) · tap one to see the task</div>
          {notes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onShowTask(t)}
              className="grid gap-1 text-left rounded-xl border border-[var(--line)] bg-[var(--bg)]/50 px-3 py-2.5 hover:border-[var(--fg)]/35 cursor-pointer"
            >
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-semibold tabular-nums text-[var(--fg)]">{prettyDate(t.date)}</span>
                {tagBadge(t.tag)}
                <span className={`text-xs font-medium ${t.done ? 'text-[var(--ok)]' : 'text-[var(--mut)]'}`}>{t.done ? '✓ Done' : 'Open'}</span>
              </span>
              <span className={`text-sm ${t.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'}`}>
                {splitTitleAndDetail(t.text).title}
              </span>
              <span className="text-sm text-[var(--fg)]/85">📝 {t.note}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
