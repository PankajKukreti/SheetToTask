import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Pin,
  Plus,
  Repeat,
} from 'lucide-react';
import type { SimpleTaskRow, SortMode } from '../types';
import {
  TODAY,
  addDays,
  formatDayHeader,
  formatMobileTopMonth,
  formatMonthNameOnly,
  getMonthGridCells,
  repeatPlan,
  shiftMonth,
} from '../lib/dates';
import { sortTasksList } from '../lib/csv';
import { getTagCardStyle, getTagColorVar } from '../lib/tags';
import { renderDetailWithLinks, renderTextWithLinks, splitTitleAndDetail } from '../lib/taskText';
import { RoundCheckButton } from './RoundCheckButton';
import { TaskAttachmentView } from './TaskAttachmentView';
import { ChecklistCardBlock } from './ChecklistCardBlock';

// Google Calendar-style mobile Schedule + collapsible Month calendar:
// Opens once with the compact dot calendar on top. Scrolling down or tapping the month header
// smoothly collapses the calendar upward (0.5s ease-in-out), leaving a continuous day-by-day
// list of tasks where empty days show a slim separated box to tap & add.

interface MobileMonthViewProps {
  monthCursor: string;
  onChangeMonth: (nextYm: string) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  collapsed: boolean;
  onSetCollapsed: (collapsed: boolean) => void;
  tasks: SimpleTaskRow[];
  sortMode: SortMode;
  isTagVisible: (task: SimpleTaskRow) => boolean;
  onToggleDone: (taskId: string) => void;
  onToggleChecklistItem: (taskId: string, itemId: string) => void;
  onOpenTask: (task: SimpleTaskRow) => void;
  onCreateTask: (date: string) => void;
  onOpenDayView: (date: string) => void;
  onZoomPhoto: (src: string) => void;
  renderTagBadge: (tag?: string) => React.ReactNode;
}

export function MobileMonthView({
  monthCursor,
  onChangeMonth,
  selectedDate,
  onSelectDate,
  collapsed,
  onSetCollapsed,
  tasks,
  sortMode,
  isTagVisible,
  onToggleDone,
  onToggleChecklistItem,
  onOpenTask,
  onCreateTask,
  onOpenDayView,
  onZoomPhoto,
  renderTagBadge,
}: MobileMonthViewProps) {
  const cells = useMemo(() => getMonthGridCells(monthCursor), [monthCursor]);
  const monthSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const listTouchRef = useRef<{ y: number; scrollTop: number } | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dayRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Agenda window starts from Today (if viewing current month) or 1st of viewed month
  const [daysCount, setDaysCount] = useState(30);
  const startDate = useMemo(() => {
    const firstOfMonth = `${monthCursor}-01`;
    if (monthCursor === TODAY.slice(0, 7)) return TODAY;
    return firstOfMonth;
  }, [monthCursor]);

  useEffect(() => {
    setDaysCount(30);
  }, [monthCursor]);

  // Build month strip: 2 months before through 10 months ahead (consistent short format Dec '26, Jan '27…)
  const monthChips = useMemo(() => {
    const chips: Array<{ ym: string; label: string }> = [];
    for (let offset = -2; offset <= 10; offset++) {
      const ym = shiftMonth(monthCursor, offset);
      chips.push({
        ym,
        label: formatMobileTopMonth(ym),
      });
    }
    return chips;
  }, [monthCursor]);

  useEffect(() => {
    activeChipRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [monthCursor]);

  // Pre-group visible task dot colors by date
  const dotsByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    tasks.forEach((t) => {
      if (!isTagVisible(t)) return;
      const list = map.get(t.date) || [];
      if (list.length < 3) {
        list.push(getTagColorVar(t.tag));
        map.set(t.date, list);
      }
    });
    return map;
  }, [tasks, isTagVisible]);

  // Ensure tapped selectedDate is included in the visible day range
  const agendaDays = useMemo(() => {
    let baseStart = startDate;
    if (selectedDate < baseStart && selectedDate.slice(0, 7) === monthCursor) {
      baseStart = selectedDate;
    }
    const list: string[] = [];
    for (let i = 0; i < daysCount; i++) {
      list.push(addDays(baseStart, i));
    }
    if (selectedDate >= baseStart && !list.includes(selectedDate)) {
      list.push(selectedDate);
      list.sort();
    }
    return list;
  }, [startDate, daysCount, selectedDate, monthCursor]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, SimpleTaskRow[]>();
    tasks.forEach((t) => {
      if (!isTagVisible(t)) return;
      const arr = map.get(t.date) || [];
      arr.push(t);
      map.set(t.date, arr);
    });
    map.forEach((arr, key) => {
      const sorted = sortTasksList(arr, sortMode);
      const active = [
        ...sorted.filter((t) => !t.done && t.pinned),
        ...sorted.filter((t) => !t.done && !t.pinned && !t.repeatId),
        ...sorted.filter((t) => !t.done && !t.pinned && t.repeatId),
      ];
      const done = sorted.filter((t) => t.done);
      map.set(key, [...active, ...done]);
    });
    return map;
  }, [tasks, isTagVisible, sortMode]);

  const jumpScrollToDate = (iso: string) => {
    onSelectDate(iso);
    window.setTimeout(() => {
      dayRowRefs.current[iso]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <section className="md:hidden w-full min-w-0 max-w-full overflow-hidden flex-1 min-h-0 flex flex-col gap-2">
      {/* Collapsible Top Half: Month Calendar + Horizontal Month Strip */}
      <div
        className={`overflow-hidden transition-all duration-500 ease-in-out ${
          collapsed ? 'max-h-0 opacity-0 pointer-events-none' : 'max-h-[440px] opacity-100'
        }`}
      >
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (t) monthSwipeRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const start = monthSwipeRef.current;
            monthSwipeRef.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
              onChangeMonth(shiftMonth(monthCursor, dx < 0 ? 1 : -1));
            }
          }}
          className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] overflow-hidden"
        >
          <div className="grid grid-cols-7 border-b border-[var(--line)]">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((wd, idx) => (
              <div
                key={idx}
                className="py-1.5 text-center text-[11px] font-medium text-[var(--mut)]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 px-1 py-1 gap-y-0.5">
            {cells.map((cell) => {
              const isSelected = selectedDate === cell.date;
              const dots = dotsByDate.get(cell.date) || [];
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => jumpScrollToDate(cell.date)}
                  className="min-h-[40px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer"
                >
                  <span
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs tabular-nums transition-colors ${
                      cell.isBaseToday
                        ? 'bg-[var(--pri-bg)] text-[var(--pri-fg)] font-semibold'
                        : isSelected
                        ? 'bg-[var(--c1)]/20 text-[var(--c1)] font-semibold ring-1 ring-[var(--c1)]/50'
                        : cell.inCurrentMonth
                        ? 'text-[var(--fg)]'
                        : 'text-[var(--mut)]/55'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  <span className="h-1.5 flex items-center justify-center gap-0.5">
                    {dots.map((cVar, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: `var(${cVar})` }}
                        className="w-1.5 h-1.5 rounded-full"
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Horizontal Month Chip Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-0.5">
          {monthChips.map((chip) => {
            const active = chip.ym === monthCursor;
            return (
              <button
                key={chip.ym}
                ref={active ? activeChipRef : undefined}
                type="button"
                onClick={() => onChangeMonth(chip.ym)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-500 ease-in-out ${
                  active
                    ? 'bg-[var(--c1)]/20 text-[var(--fg)] font-semibold border border-[var(--c1)]/50'
                    : 'bg-[var(--panel)] text-[var(--mut)] border border-[var(--line)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Sub-bar: Always offers an obvious 1-tap way back to Day view + Today + Calendar */}
      <div className="flex items-center justify-between gap-2 px-1 shrink-0">
        <button
          type="button"
          onClick={() => onOpenDayView(selectedDate)}
          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] cursor-pointer transition-colors duration-500 ease-in-out"
        >
          <CalendarDays className="w-3.5 h-3.5 text-[var(--c1)]" />
          <span>Day view</span>
        </button>

        <div className="flex items-center gap-1.5">
          {(selectedDate !== TODAY || monthCursor !== TODAY.slice(0, 7)) && (
            <button
              type="button"
              onClick={() => {
                onChangeMonth(TODAY.slice(0, 7));
                jumpScrollToDate(TODAY);
              }}
              className="min-h-[34px] px-3 py-1 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--c1)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={() => onSetCollapsed(!collapsed)}
            className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] cursor-pointer transition-colors duration-500 ease-in-out"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{collapsed ? 'Calendar' : 'Hide'}</span>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Continuous Day-by-Day Schedule List (slim empty boxes separated by dividers) */}
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (!collapsed && el.scrollTop > 14) {
            onSetCollapsed(true);
          }
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
            setDaysCount((n) => (n < 120 ? n + 14 : n));
          }
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) listTouchRef.current = { y: t.clientY, scrollTop: e.currentTarget.scrollTop };
        }}
        onTouchEnd={(e) => {
          const start = listTouchRef.current;
          listTouchRef.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dy = t.clientY - start.y;
          if (!collapsed && dy < -40) onSetCollapsed(true);
          else if (collapsed && start.scrollTop <= 2 && dy > 45) onSetCollapsed(false);
        }}
        className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--panel)] px-3 py-2 flex flex-col divide-y divide-[var(--line)]"
      >
        {agendaDays.map((iso, idx) => {
          const prevIso = idx > 0 ? agendaDays[idx - 1] : null;
          const showMonthDivider = !prevIso || prevIso.slice(0, 7) !== iso.slice(0, 7);
          const meta = formatDayHeader(iso);
          const wd = meta.fullPretty.split(',')[0].slice(0, 3);
          const dayList = tasksByDate.get(iso) || [];
          const isSelected = selectedDate === iso;

          return (
            <div
              key={iso}
              ref={(el) => {
                dayRowRefs.current[iso] = el;
              }}
              className="py-2 flex flex-col gap-1.5"
            >
              {showMonthDivider && idx > 0 && (
                <div className="pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--c1)]">
                  {formatMonthNameOnly(iso.slice(0, 7))}
                </div>
              )}

              {dayList.length === 0 ? (
                /* Empty day: slim separated compact box */
                <div
                  className={`min-h-[38px] flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors duration-500 ease-in-out ${
                    meta.isBaseToday
                      ? 'border-[var(--c1)]/45 bg-[var(--c1)]/5'
                      : isSelected
                      ? 'border-[var(--fg)]/30 bg-[var(--bg)]/80'
                      : 'border-dashed border-[var(--line)] bg-[var(--bg)]/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDayView(iso)}
                    className="inline-flex items-baseline gap-1.5 text-left min-w-0 cursor-pointer"
                  >
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        meta.isBaseToday ? 'text-[var(--c1)]' : 'text-[var(--fg)]'
                      }`}
                    >
                      {meta.dayNum}
                    </span>
                    <span className="text-xs text-[var(--mut)] truncate">
                      {wd}, {meta.monthShort}
                    </span>
                    {meta.isBaseToday && (
                      <span className="text-[11px] font-semibold text-[var(--c1)]">· Today</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCreateTask(iso)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--mut)] hover:text-[var(--c1)] shrink-0 cursor-pointer"
                  >
                    <span>Nothing planned</span>
                    <Plus className="w-3.5 h-3.5 text-[var(--c1)]" />
                  </button>
                </div>
              ) : (
                /* Day with tasks */
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenDayView(iso)}
                      className="inline-flex items-baseline gap-1.5 text-left min-w-0 cursor-pointer"
                    >
                      <span
                        className={`font-display text-lg tabular-nums leading-none ${
                          meta.isBaseToday ? 'text-[var(--c1)]' : 'text-[var(--fg)]'
                        }`}
                      >
                        {meta.dayNum}
                      </span>
                      <span className="text-xs font-medium text-[var(--fg)] truncate">
                        {wd}, {meta.monthShort}
                      </span>
                      {meta.isBaseToday && (
                        <span className="text-xs font-semibold text-[var(--c1)]">· Today</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onCreateTask(iso)}
                      aria-label={`Add task for ${meta.dayNum} ${meta.monthShort}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[var(--c1)] rounded-full hover:bg-[var(--c1)]/10 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>

                  {dayList.map((task) => {
                    const { title, detail } = splitTitleAndDetail(task.text);
                    const cVar = task.tag ? getTagColorVar(task.tag) : undefined;
                    const tagTint = getTagCardStyle(task.tag, task.done, task.pinned);
                    return (
                      <div
                        key={task.id}
                        onClick={() => onOpenTask(task)}
                        style={tagTint}
                        className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-2.5 flex items-start gap-2.5 cursor-pointer active:scale-[0.99] transition-all duration-500 ease-in-out"
                      >
                        <RoundCheckButton
                          checked={task.done}
                          onToggle={() => onToggleDone(task.id)}
                          label={`Mark "${title}" as ${task.done ? 'not done' : 'done'}`}
                          variant="done"
                          colorVar={cVar}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-medium leading-snug break-words ${
                              task.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'
                            }`}
                          >
                            {title}
                          </div>
                          {renderDetailWithLinks(detail)}
                          <ChecklistCardBlock
                            items={task.checklist}
                            taskDone={task.done}
                            onToggleItem={(itemId) => onToggleChecklistItem(task.id, itemId)}
                          />
                          {task.note && (
                            <div className="mt-1 text-xs text-[var(--fg)]/80 whitespace-pre-wrap break-words">
                              📝 {renderTextWithLinks(task.note)}
                            </div>
                          )}
                          <TaskAttachmentView
                            photo={task.photo}
                            link={task.link}
                            linkPreview={task.linkPreview}
                            done={task.done}
                            compact
                            onZoomPhoto={onZoomPhoto}
                          />
                          {(task.tag || task.repeatId || task.pinned) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {task.pinned && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--c1)]/15 text-[var(--c1)] leading-none">
                                  <Pin className="w-2.5 h-2.5" />
                                  Pinned
                                </span>
                              )}
                              {renderTagBadge(task.tag)}
                              {task.repeatId && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-[var(--line)] text-[var(--mut)] tabular-nums">
                                  <Repeat className="w-3 h-3" />
                                  {task.repeatEvery === 0 ? 'Daily' : repeatPlan(task.repeatEvery).short}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <div className="py-3 flex justify-center">
          <button
            type="button"
            onClick={() => setDaysCount((n) => n + 14)}
            className="px-4 py-1.5 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
          >
            Load 14 more days
          </button>
        </div>
      </div>
    </section>
  );
}
