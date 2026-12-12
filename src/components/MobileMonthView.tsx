import { useEffect, useMemo, useRef } from 'react';
import { ChevronDown, ChevronUp, Pin, Plus, Repeat } from 'lucide-react';
import type { SimpleTaskRow, SortMode } from '../types';
import {
  TODAY,
  formatDayHeader,
  formatMonthShort,
  getMonthGridCells,
  repeatPlan,
  shiftMonth,
} from '../lib/dates';
import { getTagCardStyle, getTagColorVar } from '../lib/tags';
import { sortTasksList } from '../lib/csv';
import { renderDetailWithLinks, renderTextWithLinks, splitTitleAndDetail } from '../lib/taskText';
import { RoundCheckButton } from './RoundCheckButton';
import { TaskAttachmentView } from './TaskAttachmentView';

interface MobileMonthViewProps {
  monthCursor: string;
  onChangeMonth: (nextYm: string) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  collapsed: boolean;
  onSetCollapsed: (collapsed: boolean) => void;
  tasks: SimpleTaskRow[];
  sortMode: SortMode;
  isTagVisible: (task: SimpleTaskRow) => boolean;
  onToggleDone: (taskId: string) => void;
  onOpenTask: (task: SimpleTaskRow) => void;
  onCreateTask: (date: string) => void;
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
  onOpenTask,
  onCreateTask,
  onZoomPhoto,
  renderTagBadge,
}: MobileMonthViewProps) {
  const cells = useMemo(() => getMonthGridCells(monthCursor), [monthCursor]);
  const monthSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const listTouchRef = useRef<{ y: number; scrollTop: number } | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  // Build month strip: 2 months before through 10 months ahead (next year shows '27)
  const monthChips = useMemo(() => {
    const chips: Array<{ ym: string; label: string }> = [];
    for (let offset = -2; offset <= 10; offset++) {
      const ym = shiftMonth(monthCursor, offset);
      chips.push({
        ym,
        label: formatMonthShort(ym),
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

  const dayTasks = sortTasksList(
    tasks.filter((t) => t.date === selectedDate && isTagVisible(t)),
    sortMode
  );
  const activeTasks = [
    ...dayTasks.filter((t) => !t.done && t.pinned),
    ...dayTasks.filter((t) => !t.done && !t.pinned && !t.repeatId),
    ...dayTasks.filter((t) => !t.done && !t.pinned && t.repeatId),
  ];
  const doneTasks = dayTasks.filter((t) => t.done);
  const selHead = formatDayHeader(selectedDate);
  const selWeekday = selHead.fullPretty.split(',')[0].slice(0, 3);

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
          {/* Weekday header */}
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

          {/* Month day numbers + task dots */}
          <div className="grid grid-cols-7 px-1 py-1 gap-y-0.5">
            {cells.map((cell) => {
              const isSelected = selectedDate === cell.date;
              const dots = dotsByDate.get(cell.date) || [];
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => onSelectDate(cell.date)}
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

        {/* Horizontal Month Chip Strip (Nov · Dec · Jan '27 · Feb '27…) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-0.5">
          {monthChips.map((chip) => {
            const active = chip.ym === monthCursor;
            return (
              <button
                key={chip.ym}
                ref={active ? activeChipRef : undefined}
                type="button"
                onClick={() => onChangeMonth(chip.ym)}
                className={`min-h-[36px] px-3.5 py-1 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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

      {/* Bottom Half (or Full Screen when collapsed): Selected Day's Tasks */}
      <div
        onScroll={(e) => {
          if (!collapsed && e.currentTarget.scrollTop > 14) {
            onSetCollapsed(true);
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
          // Swiping up on task list collapses calendar; swiping down at top expands calendar
          if (!collapsed && dy < -40) onSetCollapsed(true);
          else if (collapsed && start.scrollTop <= 2 && dy > 45) onSetCollapsed(false);
        }}
        className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-3.5 flex flex-col gap-2.5"
      >
        {/* Day Header + Collapse/Expand toggle */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)] shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span
              className={`font-display text-xl tabular-nums leading-none ${
                selHead.isBaseToday ? 'text-[var(--c1)]' : 'text-[var(--fg)]'
              }`}
            >
              {selHead.dayNum}
            </span>
            <span className="text-xs font-medium text-[var(--fg)] truncate">
              {selWeekday}, {selHead.monthShort}
            </span>
            {selHead.isBaseToday && (
              <span className="text-xs font-semibold text-[var(--c1)]">· Today</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeTasks.length > 0 && (
              <span className="text-xs text-[var(--mut)] tabular-nums">
                {activeTasks.length} open
              </span>
            )}
            {(!selHead.isBaseToday || monthCursor !== TODAY.slice(0, 7)) && (
              <button
                type="button"
                onClick={() => {
                  onChangeMonth(TODAY.slice(0, 7));
                  onSelectDate(TODAY);
                }}
                className="min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--c1)] cursor-pointer transition-colors duration-500 ease-in-out"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => onSetCollapsed(!collapsed)}
              aria-label={collapsed ? 'Show calendar' : 'Hide calendar'}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              {collapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Calendar</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Expand</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Empty day: concise 1-line row */}
        {activeTasks.length === 0 && doneTasks.length === 0 ? (
          <button
            type="button"
            onClick={() => onCreateTask(selectedDate)}
            className="min-h-[48px] w-full flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--line)] px-3.5 py-2.5 text-left text-xs text-[var(--mut)] cursor-pointer"
          >
            <span>
              Nothing planned for {selWeekday}, {selHead.dayNum} {selHead.monthShort}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--c1)] shrink-0">
              <Plus className="w-3.5 h-3.5" />
              Add task
            </span>
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            {activeTasks.map((task) => {
              const { title, detail } = splitTitleAndDetail(task.text);
              const cVar = task.tag ? getTagColorVar(task.tag) : undefined;
              const tagTint = getTagCardStyle(task.tag, task.done, task.pinned);
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task)}
                  style={tagTint}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3 flex items-start gap-2.5 cursor-pointer active:scale-[0.99] transition-all duration-500 ease-in-out"
                >
                  <RoundCheckButton
                    checked={task.done}
                    onToggle={() => onToggleDone(task.id)}
                    label={`Mark "${title}" as done`}
                    colorVar={cVar}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-medium leading-snug text-[var(--fg)] break-words">
                      {title}
                    </div>
                    {renderDetailWithLinks(detail)}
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
                            {task.repeatEvery === 0 ? 'Daily' : `${repeatPlan(task.repeatEvery).short}`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {doneTasks.length > 0 && (
              <>
                <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[var(--mut)]">
                  Done ({doneTasks.length})
                  <span className="flex-1 h-px bg-[var(--line)]" />
                </div>
                {doneTasks.map((task) => {
                  const { title } = splitTitleAndDetail(task.text);
                  return (
                    <div
                      key={task.id}
                      onClick={() => onOpenTask(task)}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--line)]/70 bg-[var(--bg)]/35 p-3 cursor-pointer transition-all duration-500 ease-in-out"
                    >
                      <RoundCheckButton
                        checked={task.done}
                        onToggle={() => onToggleDone(task.id)}
                        label={`Mark "${title}" as not done`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium leading-snug line-through text-[var(--mut)] break-words">
                          {title}
                        </div>
                        <TaskAttachmentView
                          photo={task.photo}
                          link={task.link}
                          linkPreview={task.linkPreview}
                          done
                          compact
                          onZoomPhoto={onZoomPhoto}
                        />
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            <button
              type="button"
              onClick={() => onCreateTask(selectedDate)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-xl border border-dashed border-[var(--line)] text-[var(--mut)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add task
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
