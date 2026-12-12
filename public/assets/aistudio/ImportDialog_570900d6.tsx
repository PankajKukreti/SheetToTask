import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type { SimpleTaskRow } from '../types';
import { dedupeKey, parseImportFile, type ImportedTask } from '../lib/importers';
import { splitTitleAndDetail } from '../lib/taskText';

// Import tasks from .csv or calendar (.ics) files. Duplicates (same date + title) are skipped.

interface ImportDialogProps {
  existing: SimpleTaskRow[];
  onImport: (rows: SimpleTaskRow[]) => void;
  onClose: () => void;
}

export function ImportDialog({ existing, onImport, onClose }: ImportDialogProps) {
  const [found, setFound] = useState<ImportedTask[] | null>(null);
  const [fresh, setFresh] = useState<ImportedTask[]>([]);
  const [fileNames, setFileNames] = useState<string>('');

  const readFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const all: ImportedTask[] = [];
    for (const f of Array.from(files)) {
      all.push(...parseImportFile(f.name, await f.text()));
    }
    const seen = new Set(existing.map(dedupeKey));
    const newOnes: ImportedTask[] = [];
    all.forEach((t) => {
      const key = dedupeKey(t);
      if (seen.has(key)) return;
      seen.add(key);
      newOnes.push(t);
    });
    setFileNames(Array.from(files).map((f) => f.name).join(', '));
    setFound(all);
    setFresh(newOnes);
  };

  const confirm = () => {
    const stamp = Date.now().toString(36);
    const perDay: Record<string, number> = {};
    existing.forEach((t) => (perDay[t.date] = (perDay[t.date] || 0) + 1));
    const rows = fresh.map((t, i) => {
      perDay[t.date] = (perDay[t.date] || 0) + 1;
      return { ...t, id: `i-${stamp}-${i}`, order: perDay[t.date] };
    });
    onImport(rows);
    onClose();
  };

  const skipped = found ? found.length - fresh.length : 0;

  return (
    <div role="dialog" aria-modal="true" aria-label="Import tasks" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] p-5 sm:p-6 grid gap-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Import tasks</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-[var(--panel)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--panel)] p-6 text-center cursor-pointer hover:border-[var(--c1)]">
          <Upload className="w-6 h-6 text-[var(--c1)]" />
          <span className="text-sm font-medium">{fileNames || 'Choose .csv or .ics files'}</span>
          <span className="text-xs text-[var(--mut)]">You can pick several files — they merge into one list</span>
          <input type="file" accept=".csv,.ics,text/csv,text/calendar" multiple className="sr-only" onChange={(e) => readFiles(e.target.files)} />
        </label>

        {found && found.length === 0 && (
          <p className="text-sm text-[var(--bad)]">
            No tasks found. A CSV needs at least a <b>Date</b> and a <b>Task</b> column.
          </p>
        )}

        {found && found.length > 0 && (
          <div className="grid gap-3">
            <p className="text-sm">
              Found <b>{found.length}</b>
              {skipped > 0 && <> · <span className="text-[var(--mut)]">{skipped} already here</span></>}
              {' '}· <b className="text-[var(--ok)]">{fresh.length} new</b>
            </p>
            {fresh.length > 0 && (
              <ul className="max-h-40 overflow-y-auto grid gap-1 text-xs text-[var(--mut)]">
                {fresh.slice(0, 8).map((t, i) => (
                  <li key={i} className="truncate">
                    <span className="tabular-nums text-[var(--fg)]">{t.date}</span> · {splitTitleAndDetail(t.text).title}
                  </li>
                ))}
                {fresh.length > 8 && <li>+{fresh.length - 8} more</li>}
              </ul>
            )}
          </div>
        )}

        <details className="text-xs text-[var(--mut)]">
          <summary className="cursor-pointer">Which files work?</summary>
          <ul className="mt-2 grid gap-1 list-disc pl-5">
            <li><b>CSV</b> with columns Date, Done, Tag, Task (Export from this app gives the exact format).</li>
            <li><b>Google Calendar</b>: Settings → Import &amp; export → Export, unzip, pick the .ics file.</li>
            <li><b>Outlook / Apple Calendar</b>: export or share the calendar as .ics.</li>
            <li>Repeating calendar events come in once, on their first date.</li>
          </ul>
        </details>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-[var(--line)] cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={fresh.length === 0}
            title={fresh.length === 0 ? 'Choose a file with new tasks first' : undefined}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--pri-bg)] text-[var(--pri-fg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {fresh.length > 0 ? `Import ${fresh.length}` : 'Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
