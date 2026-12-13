import { Repeat, X } from 'lucide-react';
import type { SimpleTaskRow } from '../types';
import { formatDayHeader, repeatPlan } from '../lib/dates';
import { splitTitleAndDetail } from '../lib/taskText';

// One list of every monthly repeat (bills, EMIs…): next open date and how many months are done.

interface RepeatingPanelProps {
  tasks: SimpleTaskRow[];
  today: string;
  renderTagBadge: (tag?: string) => React.ReactNode;
  onOpen: (task: SimpleTaskRow) => void;
  onClose: () => void;
}

export function RepeatingPanel({ tasks, today, renderTagBadge, onOpen, onClose }: RepeatingPanelProps) {
  const groups = new Map<string, SimpleTaskRow[]>();
  tasks.forEach((t) => {
    if (!t.repeatId || t.repeatEnded) return;
    groups.set(t.repeatId, [...(groups.get(t.repeatId) || []), t]);
  });

  const rows = [...groups.values()]
    .map((list) => {
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      const daily = sorted[0].repeatEvery === 0;
      // Daily: next = today or later (missed days don't count); others: first unticked one
      const next = (daily ? sorted.find((t) => !t.done && t.date >= today) : sorted.find((t) => !t.done)) || null;
      return { list: sorted, next, done: sorted.filter((t) => t.done).length };
    })
    // Still-running repeats first, by next date; finished ones last
    .sort((a, b) => (a.next ? a.next.date : '9999').localeCompare(b.next ? b.next.date : '9999'));

  return (
    <section className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-3.5 sm:p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--fg)] min-w-0 truncate">
          <Repeat className="w-4 h-4 text-[var(--c5)] shrink-0" />
          <span className="truncate">Repeating tasks ({rows.length})</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close repeating list"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-[var(--mut)] break-words">
          No repeating tasks yet. In Create, tap <b>↻ Doesn't repeat</b> and pick every day, every week, every month, every 3 months or every year.
        </p>
      ) : (
        <div className="flex flex-col gap-2 min-w-0">
          {rows.map(({ list, next, done }) => {
            const first = list[0];
            const title = splitTitleAndDetail(first.text).title;
            const target = next || list[list.length - 1];
            const meta = next ? formatDayHeader(next.date) : null;
            const late = next && next.date < today;
            return (
              <button
                key={first.repeatId}
                type="button"
                onClick={() => onOpen(target)}
                className="w-full min-w-0 max-w-full overflow-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-left hover:border-[var(--fg)]/30 cursor-pointer"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 max-w-full">
                  {renderTagBadge(first.tag)}
                  <span className="text-sm font-medium text-[var(--fg)] break-words min-w-0">{title}</span>
                  <span className="text-xs text-[var(--mut)] whitespace-nowrap">· {repeatPlan(first.repeatEvery).short}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums shrink-0">
                  <span className={late ? 'font-semibold text-[var(--bad)]' : 'text-[var(--fg)]'}>
                    {meta ? `Next: ${meta.dayNum} ${meta.monthShort}${late ? ' · overdue' : ''}` : 'All done'}
                  </span>
                  <span className="text-[var(--mut)]">
                    {first.repeatEvery === 0 ? `${done} days done` : `${done}/${list.length} done`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
