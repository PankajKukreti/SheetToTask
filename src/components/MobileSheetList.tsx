import { Repeat } from 'lucide-react';
import type { SimpleTaskRow } from '../types';
import { formatDayHeader, repeatPlan } from '../lib/dates';
import { getTagCardStyle, getTagColorVar } from '../lib/tags';
import { splitTitleAndDetail } from '../lib/taskText';
import { RoundCheckButton } from './RoundCheckButton';
import { TaskAttachmentView } from './TaskAttachmentView';
import { ChecklistCardBlock } from './ChecklistCardBlock';

interface MobileSheetListProps {
  rows: SimpleTaskRow[];
  totalCount: number;
  repeatRows: SimpleTaskRow[];
  availableTags: string[];
  sheetSort: 'date' | 'name' | 'created' | 'tag';
  onChangeSort: (sort: 'date' | 'name' | 'created' | 'tag') => void;
  onShowMore: () => void;
  onToggleDone: (taskId: string) => void;
  onUpdateTag: (taskId: string, nextTag: string) => void;
  onOpenTask: (task: SimpleTaskRow) => void;
  onZoomPhoto: (src: string) => void;
}

export function MobileSheetList({
  rows,
  totalCount,
  repeatRows,
  availableTags,
  sheetSort,
  onChangeSort,
  onShowMore,
  onToggleDone,
  onUpdateTag,
  onOpenTask,
  onZoomPhoto,
}: MobileSheetListProps) {
  const renderCard = (row: SimpleTaskRow, isRepeat: boolean) => {
    const { title, detail } = splitTitleAndDetail(row.text);
    const meta = formatDayHeader(row.date);
    const colorVar = row.tag ? getTagColorVar(row.tag) : undefined;
    const tagTint = getTagCardStyle(row.tag, row.done, row.pinned);
    return (
      <div
        key={row.id}
        onClick={() => onOpenTask(row)}
        style={tagTint}
        className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3 flex items-start gap-2.5 cursor-pointer transition-all duration-500 ease-in-out"
      >
        <RoundCheckButton
          checked={row.done}
          onToggle={() => onToggleDone(row.id)}
          label={`Mark "${title}" as ${row.done ? 'not done' : 'done'}`}
          colorVar={colorVar}
        />

        <div className="min-w-0 flex-1 grid gap-1.5">
          <div className={`text-sm font-medium leading-snug break-words ${row.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'}`}>
            {title}
          </div>
          {detail && (
            <div className="text-xs text-[var(--mut)] line-clamp-2 break-words">
              {detail.replace(/\n/g, ' · ')}
            </div>
          )}
          <ChecklistCardBlock items={row.checklist} taskDone={row.done} maxItems={3} />
          {row.note && (
            <div className="text-xs text-[var(--fg)]/80 line-clamp-2 break-words">📝 {row.note}</div>
          )}
          <TaskAttachmentView
            photo={row.photo}
            link={row.link}
            linkPreview={row.linkPreview}
            done={row.done}
            compact
            onZoomPhoto={onZoomPhoto}
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-wrap items-center gap-2 pt-0.5 text-xs"
          >
            <span className="text-[var(--mut)] tabular-nums">
              {isRepeat
                ? `Next: ${meta.dayNum} ${meta.monthShort} · ↻ ${repeatPlan(row.repeatEvery).short}`
                : `${meta.dayNum} ${meta.monthShort}`}
            </span>
            <span aria-hidden="true" className="text-[var(--mut)]">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                style={{ backgroundColor: `var(${getTagColorVar(row.tag)})` }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <select
                value={row.tag || ''}
                onChange={(e) => onUpdateTag(row.id, e.target.value)}
                aria-label="Change tag"
                className="py-1 pr-1 text-xs rounded border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] cursor-pointer"
              >
                <option value="">No tag</option>
                {availableTags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="md:hidden w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]">
        <div>
          <h2 className="text-base font-semibold">Task Sheet</h2>
          <p className="text-xs text-[var(--mut)] tabular-nums">
            {totalCount} tasks{repeatRows.length > 0 ? ` · ${repeatRows.length} repeating` : ''}
          </p>
        </div>
        <select
          value={sheetSort}
          onChange={(e) => onChangeSort(e.target.value as 'date' | 'name' | 'created' | 'tag')}
          aria-label="Sort the sheet"
          className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] cursor-pointer"
        >
          <option value="date">Sort: Date</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="created">Sort: Newest</option>
          <option value="tag">Sort: Tag</option>
        </select>
      </div>

      {totalCount === 0 && repeatRows.length === 0 ? (
        <p className="py-6 text-center text-xs text-[var(--mut)]">
          No tasks match your current filters.
        </p>
      ) : (
        <div className="grid gap-2">
          {rows.map((r) => renderCard(r, false))}
          {totalCount > rows.length && (
            <button
              type="button"
              onClick={onShowMore}
              className="min-h-[44px] w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
            >
              Show more ({rows.length} of {totalCount})
            </button>
          )}
        </div>
      )}

      {repeatRows.length > 0 && (
        <div className="grid gap-2 pt-1">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--mut)]">
            <Repeat className="w-3 h-3" />
            Repeating ({repeatRows.length})
            <span className="flex-1 h-px bg-[var(--line)]" />
          </div>
          {repeatRows.map((r) => renderCard(r, true))}
        </div>
      )}
    </section>
  );
}
