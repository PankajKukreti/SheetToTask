import { useState } from 'react';
import { Check, Cloud, CloudOff, Loader2, LogOut, RefreshCw, Sheet, X } from 'lucide-react';
import type { CloudSync } from '../data/cloudSync';

// Header & Drawer button:
// Connects to your own Google Sheet (via Apps Script Web App URL — DIY, zero personal keys in code)
// OR optional Firebase account. Without either, tasks stay fast and private on this device.

export function SyncButton({ sync }: { sync: CloudSync }) {
  const [openModal, setOpenModal] = useState(false);
  const [urlInput, setUrlInput] = useState(sync.sheetUrl);
  const [tokenInput, setTokenInput] = useState(sync.sheetToken);
  const [testing, setTesting] = useState(false);

  const chip =
    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer whitespace-nowrap transition-colors duration-500 ease-in-out';

  const openSetup = () => {
    setUrlInput(sync.sheetUrl);
    setTokenInput(sync.sheetToken);
    setOpenModal(true);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    const ok = await sync.connectSheet(urlInput, tokenInput);
    setTesting(false);
    if (ok) setOpenModal(false);
  };

  const lastLabel = sync.lastSyncedAt
    ? new Date(sync.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <>
      {sync.mode === 'sheet' ? (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => sync.syncNow()}
            title={
              sync.errorMessage ||
              `Synced with your Google Sheet${lastLabel ? ` at ${lastLabel}` : ''} · Tap to sync now`
            }
            className={chip}
          >
            {sync.status === 'saving' || sync.status === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 text-[var(--c1)] animate-spin" />
            ) : sync.status === 'error' ? (
              <CloudOff className="w-3.5 h-3.5 text-[var(--bad)]" />
            ) : (
              <Sheet className="w-3.5 h-3.5 text-[var(--ok)]" />
            )}
            <span className="hidden sm:inline">
              {sync.status === 'saving'
                ? 'Syncing…'
                : sync.status === 'error'
                ? 'Sheet error · retry'
                : lastLabel
                ? `Sheet · ${lastLabel}`
                : 'Sheet synced'}
            </span>
          </button>
          <button
            type="button"
            onClick={openSetup}
            title="Google Sheet sync settings"
            aria-label="Sheet sync settings"
            className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : sync.mode === 'firebase' && sync.status !== 'signed-out' && sync.status !== 'error' ? (
        <div className="inline-flex items-center gap-1">
          <span className={chip.replace('cursor-pointer', '')} title={sync.email}>
            <Cloud className="w-3.5 h-3.5 text-[var(--ok)]" />
            <span className="hidden sm:inline">
              {sync.status === 'loading' ? 'Loading…' : sync.status === 'saving' ? 'Saving…' : 'Synced'}
            </span>
          </span>
          <button
            type="button"
            onClick={sync.signOut}
            title={`Sign out (${sync.email})`}
            aria-label="Sign out"
            className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openSetup}
          className={chip}
          title="Connect your own Google Sheet for multi-device & shared sync"
        >
          <Sheet className="w-3.5 h-3.5 text-[var(--c1)]" />
          <span className="hidden sm:inline">Connect Sheet</span>
          <span className="sm:hidden">Sheet Sync</span>
        </button>
      )}

      {openModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connect your Google Sheet"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConnect}
            className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] p-5 grid gap-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Sheet className="w-4 h-4 text-[var(--ok)]" />
                  Connect Your Own Google Sheet
                </h2>
                <p className="text-xs text-[var(--mut)] mt-1 leading-relaxed">
                  Paste your Apps Script Web App URL (from <code className="text-[var(--fg)]">apps-script/Code.gs</code>) so your tasks auto-save to your own Sheet and share live with anyone who has access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-[var(--fg)]">Apps Script Web App URL</label>
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/…/exec"
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] outline-none focus:border-[var(--c1)]"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-[var(--mut)]">
                Optional Passcode <span className="font-normal">(only if you set SYNC_TOKEN in Script Properties)</span>
              </label>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Leave blank if open to your Sheet link"
                className="w-full px-3 py-2 text-sm rounded-xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] outline-none focus:border-[var(--c1)]"
              />
            </div>

            <p className="text-[11px] text-[var(--mut)] leading-relaxed rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-2.5">
              <b>DIY Privacy:</b> No personal Sheet IDs live in SheetToTask. Attached photos stay fast on your own device (Google Sheet cells hold text up to 50k chars).
            </p>

            {sync.errorMessage && (
              <p className="text-xs font-medium text-[var(--bad)]">{sync.errorMessage}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {sync.mode === 'sheet' ? (
                <button
                  type="button"
                  onClick={() => {
                    sync.disconnectSheet();
                    setOpenModal(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--bad)]/40 text-[var(--bad)] cursor-pointer"
                >
                  Disconnect Sheet
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setOpenModal(false)}
                  className="px-3.5 py-1.5 text-xs rounded-full border border-[var(--line)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={testing || !urlInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-[var(--pri-bg)] text-[var(--pri-fg)] disabled:opacity-50 cursor-pointer"
                >
                  {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {testing ? 'Connecting…' : 'Save & Sync'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
