import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Pin,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { SimpleTaskRow, SortMode } from '../types';
import { TODAY, addDays, formatDayHeader, repeatPlan } from '../lib/dates';
import { sortTasksList } from '../lib/csv';
import { getTagCardStyle, getTagColorVar } from '../lib/tags';
import { renderDetailWithLinks, renderTextWithLinks, splitTitleAndDetail } from '../lib/taskText';
import { RoundCheckButton } from './RoundCheckButton';
import { TaskAttachmentView } from './TaskAttachmentView';
import { ChecklistCardBlock } from './ChecklistCardBlock';

interface MobileDayViewProps {
  date: string;
  onChangeDate: (nextDate: string) => void;
  tasks: SimpleTaskRow[];
  sortMode: SortMode;
  isTagVisible: (task: SimpleTaskRow) => boolean;
  justDroppedId: string | null;
  onToggleDone: (taskId: string) => void;
  onToggleChecklistItem: (taskId: string, itemId: string) => void;
  onToggleDoneMany: (taskIds: string[]) => void;
  onTogglePinMany: (taskIds: string[]) => void;
  onDeleteMany: (taskIds: string[]) => void;
  onOpenTask: (task: SimpleTaskRow) => void;
  onCreateTask: (date: string) => void;
  onReorderTask: (taskId: string, targetDate: string, targetIndex: number) => void;
  onZoomPhoto: (src: string) => void;
  renderTagBadge: (tag?: string) => React.ReactNode;
}

export function MobileDayView({
  date,
  onChangeDate,
  tasks,
  sortMode,
  isTagVisible,
  justDroppedId,
  onToggleDone,
  onToggleChecklistItem,
  onToggleDoneMany,
  onTogglePinMany,
  onDeleteMany,
  onOpenTask,
  onCreateTask,
  onReorderTask,
  onZoomPhoto,
  renderTagBadge,
}: MobileDayViewProps) {
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const dayTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const cardTouchRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    longPressed: boolean;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const stepDay = (delta: number) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setSlideDir(null);
    onChangeDate(addDays(date, delta));
    window.requestAnimationFrame(() => {
      setSlideDir(delta > 0 ? 'next' : 'prev');
      timerRef.current = window.setTimeout(() => setSlideDir(null), 700);
    });
  };

  useEffect(() => {
    setSelectedIds([]);
  }, [date]);

  const head = formatDayHeader(date);
  const weekdayShort = head.fullPretty.split(',')[0].slice(0, 3);
  const dayTasks = sortTasksList(
    tasks.filter((t) => t.date === date && isTagVisible(t)),
    sortMode
  );
  const pinnedActive = dayTasks.filter((t) => !t.done && t.pinned);
  const regularOneTime = dayTasks.filter((t) => !t.done && !t.pinned && !t.repeatId);
  const regularRepeat = dayTasks.filter((t) => !t.done && !t.pinned && t.repeatId);
  const activeTasks = [...pinnedActive, ...regularOneTime, ...regularRepeat];
  const doneTasks = dayTasks.filter((t) => t.done);
  const allDayTasks = [...activeTasks, ...doneTasks];
  const totalCount = allDayTasks.length;
  const inSelectMode = selectedIds.length > 0;

  // Keep selection valid if tasks get deleted/changed externally
  useEffect(() => {
    if (selectedIds.length === 0) return;
    const valid = new Set(allDayTasks.map((t) => t.id));
    const filtered = selectedIds.filter((id) => valid.has(id));
    if (filtered.length !== selectedIds.length) {
      setSelectedIds(filtered);
    }
  }, [tasks, date, selectedIds, allDayTasks]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedSet = new Set(selectedIds);
  const selectedTasks = allDayTasks.filter((t) => selectedSet.has(t.id));
  const anySelectedOpen = selectedTasks.some((t) => !t.done);
  const allSelectedPinned = selectedTasks.length > 0 && selectedTasks.every((t) => !!t.pinned);

  // Single open task reorder helpers (↑ / ↓ arrows inside Multi-Select in Manual order)
  const singleSelectedActive =
    sortMode === 'manual' && selectedTasks.length === 1 && !selectedTasks[0].done
      ? selectedTasks[0]
      : null;

  const singleGroup = singleSelectedActive
    ? singleSelectedActive.pinned
      ? pinnedActive
      : singleSelectedActive.repeatId
      ? regularRepeat
      : regularOneTime
    : [];
  const singlePos = singleSelectedActive
    ? singleGroup.findIndex((t) => t.id === singleSelectedActive.id)
    : -1;
  const canMoveUp = singlePos > 0;
  const canMoveDown = singlePos >= 0 && singlePos < singleGroup.length - 1;

  const nudgeSelectedTask = (delta: -1 | 1) => {
    if (!singleSelectedActive || singlePos < 0) return;
    const neighbor = singleGroup[singlePos + delta];
    if (!neighbor) return;
    const othersByOrder = tasks
      .filter((t) => t.date === date && !t.done && t.id !== singleSelectedActive.id)
      .sort((a, b) => a.order - b.order);
    const neighborIdx = othersByOrder.findIndex((t) => t.id === neighbor.id);
    if (neighborIdx < 0) return;
    onReorderTask(singleSelectedActive.id, date, delta < 0 ? neighborIdx : neighborIdx + 1);
  };

  const renderCard = (task: SimpleTaskRow, isDoneSection: boolean) => {
    const { title, detail } = splitTitleAndDetail(task.text);
    const justDropped = justDroppedId === task.id;
    const isSelected = selectedSet.has(task.id);
    const pinnedStyle = !justDropped && !isSelected ? getTagCardStyle(task.tag, task.done, task.pinned) : undefined;
    const colorVar = task.tag ? getTagColorVar(task.tag) : undefined;

    return (
      <div
        data-task-id={task.id}
        onTouchStart={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, a, select, input')) return;
          const t = e.touches[0];
          if (!t) return;
          clearLongPress();
          cardTouchRef.current = {
            id: task.id,
            startX: t.clientX,
            startY: t.clientY,
            longPressed: false,
          };
          if (!inSelectMode) {
            longPressTimerRef.current = window.setTimeout(() => {
              if (cardTouchRef.current?.id === task.id) {
                cardTouchRef.current.longPressed = true;
                setSelectedIds([task.id]);
                try {
                  navigator.vibrate?.(18);
                } catch {
                  /* ignore */
                }
              }
            }, 440);
          }
        }}
        onTouchMove={(e) => {
          const cur = cardTouchRef.current;
          if (!cur || cur.id !== task.id) return;
          const t = e.touches[0];
          if (!t) return;
          if (Math.hypot(t.clientX - cur.startX, t.clientY - cur.startY) > 6) {
            clearLongPress();
          }
        }}
        onTouchEnd={() => {
          clearLongPress();
          const cur = cardTouchRef.current;
          window.setTimeout(() => {
            if (cardTouchRef.current === cur) cardTouchRef.current = null;
          }, 0);
        }}
        onTouchCancel={() => {
          clearLongPress();
          cardTouchRef.current = null;
        }}
        onClick={() => {
          if (cardTouchRef.current?.longPressed) {
            cardTouchRef.current = null;
            return;
          }
          if (inSelectMode) {
            toggleSelectId(task.id);
          } else {
            onOpenTask(task);
          }
        }}
        style={pinnedStyle}
        className={`relative w-full min-w-0 rounded-xl border p-3 flex items-start gap-2.5 transition-all duration-500 ease-in-out cursor-pointer ${
          isSelected
            ? 'border-[var(--pri-bg)] bg-[var(--pri-bg)]/12 ring-1 ring-[var(--pri-bg)]/40'
            : justDropped
            ? 'animate-task-land border-[var(--c1)] bg-[var(--bg)]'
            : isDoneSection
            ? 'border-[var(--line)]/70 bg-[var(--bg)]/40'
            : 'border-[var(--line)] bg-[var(--bg)] active:scale-[0.99]'
        }`}
      >
        <RoundCheckButton
          checked={inSelectMode ? isSelected : task.done}
          onToggle={() => (inSelectMode ? toggleSelectId(task.id) : onToggleDone(task.id))}
          label={
            inSelectMode
              ? `Select "${title}"`
              : `Mark "${title}" as ${task.done ? 'not done' : 'done'}`
          }
          variant={inSelectMode ? 'select' : 'done'}
          colorVar={colorVar}
        />

        <div className="min-w-0 flex-1">
          <div
            className={`leading-snug break-words ${
              isDoneSection
                ? 'text-sm font-medium line-through text-[var(--mut)]'
                : 'text-[15px] font-medium text-[var(--fg)]'
            }`}
          >
            {title}
          </div>
          {isDoneSection ? (
            detail && (
              <div className="mt-0.5 text-xs leading-snug text-[var(--mut)]/80 line-clamp-2 break-words">
                {detail.replace(/\n/g, ' · ')}
              </div>
            )
          ) : (
            renderDetailWithLinks(detail)
          )}
          <ChecklistCardBlock
            items={task.checklist}
            taskDone={isDoneSection}
            onToggleItem={inSelectMode ? undefined : (itemId) => onToggleChecklistItem(task.id, itemId)}
          />
          {task.note && (
            <div
              className={`mt-1 text-xs leading-snug text-[var(--fg)]/80 whitespace-pre-wrap break-words ${
                isDoneSection ? 'line-clamp-2' : ''
              }`}
            >
              📝 {renderTextWithLinks(task.note)}
            </div>
          )}
          <TaskAttachmentView
            photo={task.photo}
            link={task.link}
            linkPreview={task.linkPreview}
            done={isDoneSection}
            compact
            onZoomPhoto={onZoomPhoto}
          />
          {(task.tag || task.repeatId || task.pinned) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {task.pinned && (
                <span
                  title="Pinned to top"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--c1)]/15 text-[var(--c1)] leading-none"
                >
                  <Pin className="w-2.5 h-2.5" />
                  Pinned
                </span>
              )}
              {renderTagBadge(task.tag)}
              {task.repeatId && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-[var(--line)] text-[var(--mut)] tabular-nums">
                  <Repeat className="w-3 h-3" />
                  {task.repeatEvery === 0
                    ? 'Daily'
                    : `${repeatPlan(task.repeatEvery).short} ${task.repeatIndex}/${task.repeatTotal}`}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      onTouchStart={(e) => {
        if (inSelectMode) return;
        const t = e.touches[0];
        if (t) dayTouchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = dayTouchStartRef.current;
        dayTouchStartRef.current = null;
        if (!start || inSelectMode) return;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          stepDay(dx < 0 ? 1 : -1);
        }
      }}
      className="md:hidden flex-1 w-full min-w-0 max-w-full flex flex-col"
    >
      <section
        className={`w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-3.5 flex flex-col gap-3 transition-all duration-500 ease-in-out ${
          slideDir === 'next' ? 'animate-slide-next' : slideDir === 'prev' ? 'animate-slide-prev' : ''
        }`}
      >
      {/* Top Bar: Gmail Multi-Select Bar (with ↑/↓ move arrows for 1 open task) OR Day Header */}
      {inSelectMode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)] min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label="Cancel selection"
              className="min-w-[36px] min-h-[36px] -ml-1 flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <X className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold tabular-nums">{selectedIds.length}</span>
            {selectedIds.length < totalCount && (
              <button
                type="button"
                onClick={() => setSelectedIds(allDayTasks.map((t) => t.id))}
                className="px-2 py-1 text-xs font-medium text-[var(--c1)] cursor-pointer"
              >
                All
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {singleSelectedActive && singleGroup.length >= 2 && (
              <div className="flex items-center gap-1 pr-1 mr-0.5 border-r border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => nudgeSelectedTask(-1)}
                  disabled={!canMoveUp}
                  aria-label="Move task up"
                  title="Move up"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors duration-500 ease-in-out"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelectedTask(1)}
                  disabled={!canMoveDown}
                  aria-label="Move task down"
                  title="Move down"
                  className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors duration-500 ease-in-out"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onToggleDoneMany(selectedIds);
                setSelectedIds([]);
              }}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-[var(--ok)]/15 text-[var(--ok)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              {anySelectedOpen ? <Check className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{anySelectedOpen ? 'Done' : 'Reopen'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onTogglePinMany(selectedIds);
                setSelectedIds([]);
              }}
              aria-label={allSelectedPinned ? 'Unpin selected' : 'Pin selected'}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-[var(--c1)]/15 text-[var(--c1)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{allSelectedPinned ? 'Unpin' : 'Pin'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onDeleteMany(selectedIds);
                setSelectedIds([]);
              }}
              aria-label="Delete selected"
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-[var(--bad)]/15 text-[var(--bad)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)] min-w-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span
              className={`font-display text-2xl tabular-nums leading-none shrink-0 ${
                head.isBaseToday ? 'text-[var(--c1)]' : 'text-[var(--fg)]'
              }`}
            >
              {head.dayNum}
            </span>
            <span className="text-xs text-[var(--mut)] truncate">
              {head.monthShort} · {weekdayShort}
            </span>
            {head.isBaseToday && (
              <span className="text-xs font-semibold text-[var(--c1)] shrink-0">· Today</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {activeTasks.length > 0 && (
              <span className="text-xs text-[var(--mut)] tabular-nums pr-1">
                {activeTasks.length} open
              </span>
            )}
            {!head.isBaseToday && (
              <button
                type="button"
                onClick={() => onChangeDate(TODAY)}
                className="min-h-[38px] px-2.5 py-1 text-xs font-medium rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--c1)] cursor-pointer transition-colors duration-500 ease-in-out"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={() => stepDay(-1)}
              aria-label="Previous day"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepDay(1)}
              aria-label="Next day"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer transition-colors duration-500 ease-in-out"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Empty Day: concise 1-line prompt (never a big blank box) */}
      {totalCount === 0 ? (
        <button
          type="button"
          onClick={() => onCreateTask(date)}
          className="min-h-[48px] w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--line)] px-3.5 py-2.5 text-left text-xs text-[var(--mut)] hover:text-[var(--fg)] hover:border-[var(--fg)]/35 cursor-pointer transition-colors duration-500 ease-in-out"
        >
          <span className="min-w-0 break-words">
            Nothing planned for {weekdayShort}, {head.dayNum} {head.monthShort}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--c1)] shrink-0">
            <Plus className="w-3.5 h-3.5" />
            Add task
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-2 min-w-0">
          {activeTasks.map((task, idx) => {
            const firstRepeating =
              !!task.repeatId &&
              !task.pinned &&
              (idx === 0 || !activeTasks[idx - 1].repeatId || !!activeTasks[idx - 1].pinned);

            return (
              <Fragment key={task.id}>
                {firstRepeating && (
                  <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[var(--mut)]">
                    <Repeat className="w-3 h-3" />
                    Repeating
                    <span className="flex-1 h-px bg-[var(--line)]" />
                  </div>
                )}
                {renderCard(task, false)}
              </Fragment>
            );
          })}

          {doneTasks.length > 0 && (
            <>
              <div className="flex items-center gap-2 pt-1.5 text-[11px] font-medium text-[var(--mut)]">
                Done ({doneTasks.length})
                <span className="flex-1 h-px bg-[var(--line)]" />
              </div>
              {doneTasks.map((task) => (
                <Fragment key={task.id}>{renderCard(task, true)}</Fragment>
              ))}
            </>
          )}

          <button
            type="button"
            onClick={() => onCreateTask(date)}
            className="min-h-[44px] mt-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-xl border border-dashed border-[var(--line)] text-[var(--mut)] hover:text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer transition-colors duration-500 ease-in-out"
          >
            <Plus className="w-4 h-4" />
            Add task
          </button>
        </div>
      )}
      </section>
    </div>
  );
}
