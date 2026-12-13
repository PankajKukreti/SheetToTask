import { ArrowLeft, Calendar, X } from 'lucide-react';
import type { SimpleTaskRow } from '../types';
import { formatDayHeader } from '../lib/dates';
import { getTagCardStyle, getTagColorVar } from '../lib/tags';
import { highlightMatch, splitTitleAndDetail } from '../lib/taskText';
import { RoundCheckButton } from './RoundCheckButton';
import { TaskAttachmentView } from './TaskAttachmentView';
import { ChecklistCardBlock } from './ChecklistCardBlock';

interface MobileSearchOverlayProps {
  open: boolean;
  query: string;
  onChangeQuery: (q: string) => void;
  results: SimpleTaskRow[];
  onClose: () => void;
  onToggleDone: (taskId: string) => void;
  onOpenTask: (task: SimpleTaskRow) => void;
  onJumpToDate: (date: string) => void;
  onZoomPhoto: (src: string) => void;
}

export function MobileSearchOverlay({
  open,
  query,
  onChangeQuery,
  results,
  onClose,
  onToggleDone,
  onOpenTask,
  onJumpToDate,
  onZoomPhoto,
}: MobileSearchOverlayProps) {
  if (!open) return null;

  const trimmed = query.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search tasks"
      className="md:hidden fixed inset-0 z-50 bg-[var(--bg)] text-[var(--fg)] flex flex-col overflow-x-hidden"
    >
      <div className="flex items-center gap-2 px-2 h-14 border-b border-[var(--line)] bg-[var(--panel)] shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <input
          type="search"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Search tasks, notes, or tags…"
          autoFocus
          className="flex-1 min-w-0 bg-transparent text-base text-[var(--fg)] placeholder:text-[var(--mut)] outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => onChangeQuery('')}
            aria-label="Clear search"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2 min-w-0">
        {!trimmed ? (
          <p className="py-8 text-center text-sm text-[var(--mut)]">
            Type to search task names, descriptions, notes, dates or tags.
          </p>
        ) : results.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--mut)]">
            No tasks match &ldquo;{trimmed}&rdquo;.
          </p>
        ) : (
          <>
            <div className="px-1 text-xs text-[var(--mut)] tabular-nums">
              {results.length} {results.length === 1 ? 'task' : 'tasks'} found
            </div>
            {results.map((r) => {
              const { title, detail } = splitTitleAndDetail(r.text);
              const meta = formatDayHeader(r.date);
              const cVar = r.tag ? getTagColorVar(r.tag) : '';
              const tagTint = getTagCardStyle(r.tag, r.done, r.pinned);
              return (
                <div
                  key={r.id}
                  onClick={() => {
                    onClose();
                    onOpenTask(r);
                  }}
                  style={tagTint}
                  className="w-full min-w-0 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3 flex items-start gap-2.5 cursor-pointer transition-all duration-500 ease-in-out"
                >
                  <RoundCheckButton
                    checked={r.done}
                    onToggle={() => onToggleDone(r.id)}
                    label={`Mark "${title}" as done`}
                    colorVar={cVar || undefined}
                  />

                  <div className="min-w-0 flex-1 grid gap-1">
                    <div
                      className={`text-sm font-medium leading-snug break-words ${
                        r.done ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]'
                      }`}
                    >
                      {highlightMatch(title, trimmed)}
                    </div>
                    {detail && (
                      <div className="text-xs text-[var(--mut)] line-clamp-2 break-words">
                        {highlightMatch(detail.replace(/\n/g, ' · '), trimmed)}
                      </div>
                    )}
                    <ChecklistCardBlock items={r.checklist} taskDone={r.done} maxItems={3} />
                    {r.note && (
                      <div className="text-xs text-[var(--fg)]/80 line-clamp-2 break-words">
                        📝 {highlightMatch(r.note, trimmed)}
                      </div>
                    )}
                    <TaskAttachmentView
                      photo={r.photo}
                      link={r.link}
                      linkPreview={r.linkPreview}
                      done={r.done}
                      compact
                      onZoomPhoto={onZoomPhoto}
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {r.tag && (
                        <span
                          style={{
                            color: `var(${cVar})`,
                            backgroundColor: `color-mix(in srgb, var(${cVar}) 13%, transparent)`,
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium leading-none"
                        >
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: `var(${cVar})` }}
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                          />
                          {highlightMatch(r.tag, trimmed)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          onJumpToDate(r.date);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-[var(--c1)] tabular-nums cursor-pointer"
                      >
                        <Calendar className="w-3 h-3" />
                        {meta.dayNum} {meta.monthShort}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
