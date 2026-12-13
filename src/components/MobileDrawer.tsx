import { useState } from 'react';
import {
  Calendar,
  CalendarDays,
  Check,
  Download,
  PieChart,
  Repeat,
  Share2,
  Smartphone,
  Table,
  Upload,
  X,
} from 'lucide-react';
import { APP_VERSION, type SortMode } from '../types';
import type { CloudSync } from '../data/cloudSync';
import { SyncButton } from './SyncButton';
import { usePWAInstall } from '../lib/usePWAInstall';
import { getTagColorVar } from '../lib/tags';

export type MobileViewChoice = 'day' | 'month' | 'report' | 'sheet';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  activeView: MobileViewChoice;
  onSelectView: (view: MobileViewChoice) => void;
  sortMode: SortMode;
  onChangeSort: (mode: SortMode) => void;
  usedTags: string[];
  hiddenTags: Record<string, boolean>;
  openTagCounts: Map<string, number>;
  anyTagHidden: boolean;
  onToggleTag: (tagName: string) => void;
  onShowAllTags: () => void;
  repeatingCount: number;
  onOpenRepeating: () => void;
  onImport: () => void;
  onExport: () => void;
  sync: CloudSync;
  sampleCount: number;
  onShowSampleTasks: () => void;
}

export function MobileDrawer({
  open,
  onClose,
  activeView,
  onSelectView,
  sortMode,
  onChangeSort,
  usedTags,
  hiddenTags,
  openTagCounts,
  anyTagHidden,
  onToggleTag,
  onShowAllTags,
  repeatingCount,
  onOpenRepeating,
  onImport,
  onExport,
  sync,
  sampleCount,
  onShowSampleTasks,
}: MobileDrawerProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const handleShareApp = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}`;
    const shareData = {
      title: 'SheetToTask',
      text: 'Free, simple task planner with day, month & sheet views.',
      url: shareUrl,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        onClose();
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch {
      /* ignore */
    }
  };

  if (!open && !showIOSGuide) return null;

  const calendarViews: Array<{ id: MobileViewChoice; label: string; icon: typeof CalendarDays }> = [
    { id: 'day', label: 'Day', icon: CalendarDays },
    { id: 'month', label: 'Month & Schedule', icon: Calendar },
  ];

  const overviewViews: Array<{ id: MobileViewChoice; label: string; icon: typeof PieChart }> = [
    { id: 'report', label: 'Report', icon: PieChart },
    { id: 'sheet', label: 'Sheet', icon: Table },
  ];

  const sortItems: Array<{ id: SortMode; label: string }> = [
    { id: 'manual', label: 'Manual order' },
    { id: 'tag', label: 'By tag' },
    { id: 'open', label: 'Open first' },
  ];

  const renderViewButton = (item: { id: MobileViewChoice; label: string; icon: typeof CalendarDays }) => {
    const Icon = item.icon;
    const active = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectView(item.id);
          onClose();
        }}
        className={`min-h-[42px] w-full flex items-center gap-3.5 px-4 rounded-full text-sm transition-colors cursor-pointer ${
          active
            ? 'bg-[var(--pri-bg)]/15 text-[var(--pri-bg)] font-semibold'
            : 'text-[var(--fg)] hover:bg-[var(--bg)]'
        }`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="md:hidden fixed inset-0 z-50 flex"
        >
          <div
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[82vw] max-w-[300px] h-full bg-[var(--panel)] text-[var(--fg)] border-r border-[var(--line)] flex flex-col shadow-2xl overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between px-4 h-12 border-b border-[var(--line)] shrink-0">
              <span className="text-lg font-semibold tracking-tight">SheetToTask</span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 1. Calendar Views */}
            <nav className="p-3 grid gap-0.5" aria-label="Views">
              <div className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                Views
              </div>
              {calendarViews.map(renderViewButton)}
            </nav>

            <div className="h-px bg-[var(--line)] mx-4 shrink-0" />

            {/* 2. Overview: Report & Sheet */}
            <nav className="p-3 grid gap-0.5" aria-label="Overview">
              <div className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                Overview
              </div>
              {overviewViews.map(renderViewButton)}
            </nav>

            <div className="h-px bg-[var(--line)] mx-4 shrink-0" />

            {/* 3. Schedule: Repeating */}
            <div className="p-3 grid gap-0.5">
              <div className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                Schedule
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenRepeating();
                  onClose();
                }}
                className="min-h-[42px] w-full flex items-center justify-between gap-3 px-4 rounded-full text-sm text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer"
              >
                <span className="flex items-center gap-3.5">
                  <Repeat className="w-5 h-5 shrink-0 text-[var(--c5)]" />
                  <span>Repeating</span>
                </span>
                {repeatingCount > 0 && (
                  <span className="text-xs text-[var(--mut)] tabular-nums">{repeatingCount}</span>
                )}
              </button>
            </div>

            {usedTags.length > 0 && (
              <>
                <div className="h-px bg-[var(--line)] mx-4 shrink-0" />
                <div className="p-3 grid gap-0.5">
                  <div className="flex items-center justify-between px-4 pb-1">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                      Tags
                    </span>
                    {anyTagHidden && (
                      <button
                        type="button"
                        onClick={() => {
                          onShowAllTags();
                          onClose();
                        }}
                        className="text-xs font-medium text-[var(--c1)] cursor-pointer"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                  {usedTags.map((tName) => {
                    const checked = !hiddenTags[tName.toLowerCase()];
                    const cVar = getTagColorVar(tName);
                    const count = openTagCounts.get(tName.toLowerCase()) || 0;
                    return (
                      <button
                        key={tName}
                        type="button"
                        onClick={() => {
                          onToggleTag(tName);
                          onClose();
                        }}
                        aria-pressed={checked}
                        className="min-h-[40px] w-full flex items-center justify-between gap-2 px-4 rounded-full text-sm hover:bg-[var(--bg)] cursor-pointer"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            style={
                              checked
                                ? { backgroundColor: `var(${cVar})` }
                                : { boxShadow: `inset 0 0 0 1.5px var(${cVar})` }
                            }
                            className="w-3 h-3 rounded-full shrink-0"
                          />
                          <span className={`truncate ${checked ? 'text-[var(--fg)]' : 'text-[var(--mut)] line-through'}`}>
                            {tName}
                          </span>
                        </span>
                        {count > 0 && (
                          <span className="text-xs text-[var(--mut)] tabular-nums shrink-0">{count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="h-px bg-[var(--line)] mx-4 shrink-0" />

            {/* 5. Sort tasks */}
            <div className="p-3 grid gap-0.5">
              <div className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                Sort tasks
              </div>
              {sortItems.map((s) => {
                const active = sortMode === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChangeSort(s.id);
                      onClose();
                    }}
                    className="min-h-[40px] w-full flex items-center justify-between px-4 rounded-full text-sm text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer"
                  >
                    <span>{s.label}</span>
                    {active && <Check className="w-4 h-4 text-[var(--pri-bg)]" />}
                  </button>
                );
              })}
            </div>

            <div className="h-px bg-[var(--line)] mx-4 shrink-0" />

            {/* 6. Tools */}
            <div className="p-3 grid gap-0.5">
              <div className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--mut)]">
                Tools
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onImport();
                }}
                className="min-h-[42px] w-full flex items-center gap-3.5 px-4 rounded-full text-sm text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer"
              >
                <Upload className="w-5 h-5 shrink-0 text-[var(--mut)]" />
                <span>Import (.csv / .ics)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExport();
                  onClose();
                }}
                className="min-h-[42px] w-full flex items-center gap-3.5 px-4 rounded-full text-sm text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer"
              >
                <Download className="w-5 h-5 shrink-0 text-[var(--mut)]" />
                <span>Export (.csv)</span>
              </button>

              <button
                type="button"
                onClick={handleShareApp}
                className="min-h-[42px] w-full flex items-center justify-between gap-3 px-4 rounded-full text-sm text-[var(--fg)] hover:bg-[var(--bg)] cursor-pointer transition-colors duration-500 ease-in-out"
              >
                <span className="flex items-center gap-3.5">
                  <Share2 className="w-5 h-5 shrink-0 text-[var(--c1)]" />
                  <span>Share SheetToTask</span>
                </span>
                {shareCopied && (
                  <span className="text-xs font-medium text-[var(--ok)]">Link copied</span>
                )}
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={async () => {
                    if (isInstallable) {
                      await install();
                      onClose();
                    } else {
                      onClose();
                      setShowIOSGuide(true);
                    }
                  }}
                  className="min-h-[42px] w-full flex items-center gap-3.5 px-4 rounded-full text-sm font-medium text-[var(--pri-bg)] hover:bg-[var(--bg)] cursor-pointer"
                >
                  <Smartphone className="w-5 h-5 shrink-0" />
                  <span>Add to Home screen</span>
                </button>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[var(--line)]">
              <SyncButton sync={sync} />
            </div>

            {/* About section (replaces repeated page footer on phone) */}
            <div className="mt-auto px-5 py-4 border-t border-[var(--line)] text-xs text-[var(--mut)] leading-relaxed grid gap-1.5">
              <div className="font-medium text-[var(--fg)]">About SheetToTask · {APP_VERSION}</div>
              <div>
                Free &amp; open source ·{' '}
                {sync.status === 'synced' || sync.status === 'saving'
                  ? 'Synced to your account'
                  : 'Your tasks stay on this device'}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <a
                  href="https://github.com/PankajKukreti/SheetToTask"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 text-[var(--c1)] hover:opacity-85"
                >
                  Make it yours
                </a>
                {sampleCount === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onShowSampleTasks();
                      onClose();
                    }}
                    className="underline underline-offset-2 text-[var(--fg)] cursor-pointer"
                  >
                    Show sample tasks
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add to Home screen"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] p-5 grid gap-3 shadow-xl">
            <h3 className="text-base font-semibold">Add SheetToTask to Home screen</h3>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              <b>iPhone / iPad (Safari):</b> Tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>.<br />
              <b>Android / Desktop (Chrome / Edge):</b> Tap the install icon in the address bar or <strong>⋮ &rarr; Install app / Add to Home screen</strong>.<br /><br />
              <span className="text-xs">Tip: If you connected a DIY Google Sheet, keep opening your standalone GitHub Pages link for the custom app icon &amp; offline PWA support.</span>
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="min-h-[44px] w-full rounded-xl bg-[var(--pri-bg)] text-[var(--pri-fg)] text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
