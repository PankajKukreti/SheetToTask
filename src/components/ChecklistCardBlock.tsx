import { Check, CheckSquare } from 'lucide-react';
import type { ChecklistItem } from '../types';
import { checklistSummary } from '../lib/checklist';

interface ChecklistCardBlockProps {
  items?: ChecklistItem[];
  taskDone?: boolean;
  onToggleItem?: (itemId: string) => void;
  maxItems?: number;
}

export function ChecklistCardBlock({
  items,
  taskDone = false,
  onToggleItem,
  maxItems = 4,
}: ChecklistCardBlockProps) {
  if (!items || items.length === 0) return null;
  const openItems = items.filter((i) => !i.done);
  const doneItems = items.filter((i) => i.done);
  const { total, done } = checklistSummary(items);

  // Show open items first, then completed items if space remains
  const preview = [...openItems, ...doneItems].slice(0, maxItems);
  const remaining = items.length - preview.length;

  return (
    <div className="mt-1.5 grid gap-1 min-w-0">
      <div className="flex flex-col gap-1 min-w-0">
        {preview.map((item) => (
          <div
            key={item.id}
            onClick={(e) => {
              if (!onToggleItem) return;
              e.stopPropagation();
              onToggleItem(item.id);
            }}
            className={`flex items-start gap-1.5 text-xs leading-snug min-w-0 ${
              onToggleItem ? 'cursor-pointer hover:text-[var(--fg)]' : ''
            }`}
          >
            <span
              aria-hidden="true"
              className={`mt-[2px] w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                item.done
                  ? 'border-[var(--ok)] bg-[var(--ok)] text-white'
                  : 'border-[var(--mut)]/65 bg-transparent'
              }`}
            >
              {item.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
            </span>
            <span
              className={`min-w-0 break-words ${
                item.done || taskDone ? 'line-through text-[var(--mut)]' : 'text-[var(--fg)]/90'
              }`}
            >
              {item.text}
            </span>
          </div>
        ))}
      </div>
      {(remaining > 0 || total > 1) && (
        <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--mut)] tabular-nums">
          <CheckSquare className="w-3 h-3 shrink-0" />
          <span>
            {done}/{total} checked{remaining > 0 ? ` · +${remaining} more` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
