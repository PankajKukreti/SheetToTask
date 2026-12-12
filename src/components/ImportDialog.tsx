import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type { SimpleTaskRow } from '../types';
import { dedupeKey, parseImportFile, type ImportedTask } from '../lib/importers';
import { splitTitleAndDetail } from '../lib/taskText';

// Import tasks from .csv or calendar (.ics) files.
// Always gives two clear choices: Merge with current tasks (default) or Start fresh (Replace all).

export type ImportMode = 'merge' | 'replace';

interface ImportDialogProps {
  existing: SimpleTaskRow[];
  onImport: (rows: SimpleTaskRow[], mode: ImportMode) => void;
  onClose: () => void;
}

export function ImportDialog({ existing, onImport, onClose }: ImportDialogProps) {
  const [found, setFound] = useState<ImportedTask[] | null>(null);
  const [fresh, setFresh] = useState<ImportedTask[]>([]);
  const [fileUnique, setFileUnique] = useState<ImportedTask[]>([]);
  const [fileNames, setFileNames] = useState<string>('');
  const [mode, setMode] = useState<ImportMode>('merge');

  const readFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const all: ImportedTask[] = [];
    for (const f of Array.from(files)) {
      all.push(...parseImportFile(f.name, await f.text()));
    }
    const seenInFile = new Set<string>();
    const uniqueInFile: ImportedTask[] = [];
    all.forEach((t) => {
      const key = dedupeKey(t);
      if (seenInFile.has(key)) return;
      seenInFile.add(key);
      uniqueInFile.push(t);
    });

    const seenExisting = new Set(existing.map(dedupeKey));
    const newOnes = uniqueInFile.filter((t) => !seenExisting.has(dedupeKey(t)));

    setFileNames(Array.from(files).map((f) => f.name).join(', '));
    setFound(all);
    setFileUnique(uniqueInFile);
    setFresh(newOnes);
    setMode('merge');
  };

  const toImport = mode === 'replace' ? fileUnique : fresh;
  const skipped = found ? fileUnique.length - fresh.length : 0;

  const confirm = () => {
    if (toImport.length === 0) return;
    const stamp = Date.now().toString(36);
    const perDay: Record<string, number> = {};
    if (mode === 'merge') {
      existing.forEach((t) => (perDay[t.date] = (perDay[t.date] || 0) + 1));
    }
    const rows = toImport.map((t, i) => {
      perDay[t.date] = (perDay[t.date] || 0) + 1;
      return { ...t, id: `i-${stamp}-${i}`, order: perDay[t.date] };
    });
    onImport(rows, mode);
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Import tasks" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] p-5 sm:p-6 grid gap-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Import tasks</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-full hover:bg-[var(--panel)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="grid place-items-center gap-2 rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--panel)] p-6 text-center cursor-pointer hover:border-[var(--c1)] transition-colors duration-500 ease-in-out">
          <Upload className="w-6 h-6 text-[var(--c1)]" />
          <span className="text-sm font-medium break-words max-w-full">{fileNames || 'Choose .csv or .ics files'}</span>
          <span className="text-xs text-[var(--mut)]">You can pick several files — they merge into one list</span>
          <input type="file" accept=".csv,.ics,text/csv,text/calendar" multiple className="sr-only" onChange={(e) => readFiles(e.target.files)} />
        </label>

        {found && found.length === 0 && (
          <p className="text-sm text-[var(--bad)]">
            No tasks found. A CSV needs at least a <b>Date</b> and a <b>Task</b> column.
          </p>
        )}

        {found && fileUnique.length > 0 && (
          <div className="grid gap-3">
            <p className="text-sm">
              Found <b>{fileUnique.length}</b>
              {mode === 'merge' && skipped > 0 && (
                <> · <span className="text-[var(--mut)]">{skipped} already here</span></>
              )}
              {' '}·{' '}
              <b className="text-[var(--ok)]">
                {mode === 'replace' ? `${fileUnique.length} to load` : `${fresh.length} new`}
              </b>
            </p>

            {/* Always offer the same 2 choices: Merge (default) or Start fresh */}
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => setMode('merge')}
                aria-pressed={mode === 'merge'}
                className={`text-left rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all duration-500 ease-in-out ${
                  mode === 'merge'
                    ? 'border-[var(--c1)] bg-[var(--c1)]/10'
                    : 'border-[var(--line)] bg-[var(--panel)] hover:border-[var(--fg)]/30'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      mode === 'merge' ? 'border-[var(--c1)]' : 'border-[var(--mut)]/60'
                    }`}
                  >
                    {mode === 'merge' && <span className="w-2 h-2 rounded-full bg-[var(--c1)]" />}
                  </span>
                  <span className="text-sm font-semibold text-[var(--fg)]">Merge with current tasks</span>
                </div>
                <p className="mt-0.5 pl-6 text-xs text-[var(--mut)]">
                  Keep your {existing.length} current tasks, skip duplicates, and add {fresh.length} new.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('replace')}
                aria-pressed={mode === 'replace'}
                className={`text-left rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all duration-500 ease-in-out ${
                  mode === 'replace'
                    ? 'border-[var(--bad)] bg-[var(--bad)]/10'
                    : 'border-[var(--line)] bg-[var(--panel)] hover:border-[var(--fg)]/30'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      mode === 'replace' ? 'border-[var(--bad)]' : 'border-[var(--mut)]/60'
                    }`}
                  >
                    {mode === 'replace' && <span className="w-2 h-2 rounded-full bg-[var(--bad)]" />}
                  </span>
                  <span className="text-sm font-semibold text-[var(--fg)]">Start fresh (Replace all tasks)</span>
                </div>
                <p className="mt-0.5 pl-6 text-xs text-[var(--mut)]">
                  Clear all {existing.length} current tasks and load only the {fileUnique.length} tasks from this file.
                </p>
              </button>
            </div>

            {mode === 'replace' && existing.length > 0 && (
              <p className="text-xs text-[var(--bad)] bg-[var(--bad)]/10 border border-[var(--bad)]/30 rounded-lg px-3 py-2">
                Replaces your current {existing.length} tasks (you can tap <b>Undo</b> right after if needed).
              </p>
            )}

            {toImport.length > 0 && (
              <ul className="max-h-32 overflow-y-auto grid gap-1 text-xs text-[var(--mut)]">
                {toImport.slice(0, 6).map((t, i) => (
                  <li key={i} className="truncate">
                    <span className="tabular-nums text-[var(--fg)]">{t.date}</span> · {splitTitleAndDetail(t.text).title}
                  </li>
                ))}
                {toImport.length > 6 && <li>+{toImport.length - 6} more</li>}
              </ul>
            )}
          </div>
        )}

        <details className="text-xs text-[var(--mut)]">
          <summary className="cursor-pointer">Which files work?</summary>
          <ul className="mt-2 grid gap-1 list-disc pl-5">
            <li><b>CSV</b> with columns Date, Done, Tag, Task (Export from this app gives the exact format, including Repeat &amp; Note).</li>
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
            disabled={toImport.length === 0}
            title={toImport.length === 0 ? 'Choose a file with tasks to import first' : undefined}
            className={`px-4 py-2 text-sm font-semibold rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              mode === 'replace'
                ? 'bg-[var(--bad)] text-white'
                : 'bg-[var(--pri-bg)] text-[var(--pri-fg)]'
            }`}
          >
            {toImport.length > 0
              ? mode === 'replace'
                ? `Replace with ${toImport.length}`
                : `Merge ${toImport.length}`
              : 'Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
