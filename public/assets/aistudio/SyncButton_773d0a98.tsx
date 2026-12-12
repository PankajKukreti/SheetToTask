import { useState } from 'react';
import { Cloud, CloudOff, LogOut } from 'lucide-react';
import type { CloudSync } from '../data/cloudSync';

// Header button: "Sign in to sync" (with a one-time privacy note) or the synced status + Sign out.
// Hidden completely when Firebase isn't set up — then tasks stay on this device.

const NOTE_SEEN_KEY = 'sheettotask.syncNoteSeen';

export function SyncButton({ sync }: { sync: CloudSync }) {
  const [showNote, setShowNote] = useState(false);
  if (!sync.available) return null;

  const chip =
    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--fg)] hover:border-[var(--fg)]/40 cursor-pointer whitespace-nowrap';

  if (sync.status === 'signed-out' || sync.status === 'error') {
    const start = () => {
      let seen = false;
      try {
        seen = localStorage.getItem(NOTE_SEEN_KEY) === '1';
      } catch {
        /* ignore */
      }
      if (seen) sync.signIn();
      else setShowNote(true);
    };
    return (
      <>
        <button type="button" onClick={start} className={chip} title="Sign in to use your tasks on every device">
          {sync.status === 'error' ? <CloudOff className="w-3.5 h-3.5 text-[var(--bad)]" /> : <Cloud className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{sync.status === 'error' ? 'Sync failed · retry' : 'Sign in to sync'}</span>
        </button>

        {showNote && (
          <div role="dialog" aria-modal="true" aria-label="About sync" className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-[var(--fg)] p-6 grid gap-4 shadow-xl">
              <h2 className="text-lg font-semibold">Use your tasks on every device</h2>
              <p className="text-sm text-[var(--mut)] leading-relaxed">
                Your tasks are saved securely in this app's cloud (Google Firebase) so they show up on your phone and computer.
                Only you can see them in the app. Google shares just your name and email — no access to your Drive or files.
              </p>
              <p className="text-sm text-[var(--mut)]">Prefer to keep everything on this device? Just skip sign-in.</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNote(false)} className="px-4 py-2 text-sm rounded-lg border border-[var(--line)] cursor-pointer">
                  Keep on this device
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem(NOTE_SEEN_KEY, '1');
                    } catch {
                      /* ignore */
                    }
                    setShowNote(false);
                    sync.signIn();
                  }}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--pri-bg)] text-[var(--pri-fg)] cursor-pointer"
                >
                  Continue with Google
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  const label = sync.status === 'loading' ? 'Loading…' : sync.status === 'saving' ? 'Saving…' : 'Synced';
  return (
    <div className="inline-flex items-center gap-1">
      <span className={chip.replace('cursor-pointer', '')} title={sync.email}>
        <Cloud className="w-3.5 h-3.5 text-[var(--ok)]" />
        <span className="hidden sm:inline">{label}</span>
      </span>
      <button type="button" onClick={sync.signOut} title={`Sign out (${sync.email})`} aria-label="Sign out" className="p-1.5 rounded-full text-[var(--mut)] hover:text-[var(--fg)] cursor-pointer">
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
