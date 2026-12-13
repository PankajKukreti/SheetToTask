import { useCallback, useEffect, useRef, useState } from 'react';
import type { SimpleTaskRow } from '../types';

// Optional DIY sync:
// 1. Google Sheet sync (paste your own Apps Script Web App URL inside "Connect Sheet").
//    Zero personal keys or IDs live in the codebase; each person connects their own Sheet.
// 2. Optional Firebase sync (only switches on when public/firebase-config.js is filled in).
// Without either, tasks stay fast and private on this device (localStorage).

const FIREBASE_VERSION = '10.12.2';
const cdn = (name: string) => `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-${name}.js`;
const load = (url: string): Promise<any> => import(/* @vite-ignore */ url);

const SHEET_URL_KEY = 'sheettotask.sheetUrl.v1';
const SHEET_TOKEN_KEY = 'sheettotask.sheetToken.v1';
const PHOTO_CACHE_KEY = 'sheettotask.photos.v1';
const POLL_MS = 9000;

declare global {
  interface Window {
    SHEETTOTASK_FIREBASE?: Record<string, string> | null;
  }
}

export type SyncStatus = 'off' | 'signed-out' | 'loading' | 'synced' | 'saving' | 'error';
export type SyncMode = 'off' | 'sheet' | 'firebase';

export interface CloudSync {
  available: boolean;
  mode: SyncMode;
  status: SyncStatus;
  email: string;
  sheetUrl: string;
  sheetToken: string;
  lastSyncedAt: number | null;
  errorMessage: string | null;
  signIn: () => void;
  signOut: () => void;
  connectSheet: (url: string, token?: string) => Promise<boolean>;
  disconnectSheet: () => void;
  syncNow: () => Promise<boolean>;
}

const isSample = (t: SimpleTaskRow) => t.id.startsWith('s-');

/** Strip heavy base64 photos before pushing to Google Sheets (50k cell limit), keeping them locally. */
function stripPhotosForSheet(rows: SimpleTaskRow[]): SimpleTaskRow[] {
  const photoMap: Record<string, string> = {};
  const stripped = rows.map((r) => {
    if (r.photo) photoMap[r.id] = r.photo;
    if (!r.photo) return r;
    const { photo: _ignored, ...rest } = r;
    return rest;
  });
  try {
    localStorage.setItem(PHOTO_CACHE_KEY, JSON.stringify(photoMap));
  } catch {
    /* ignore storage quota */
  }
  return stripped;
}

function mergeLocalPhotos(rows: SimpleTaskRow[], localRows: SimpleTaskRow[]): SimpleTaskRow[] {
  let cachedPhotos: Record<string, string> = {};
  try {
    cachedPhotos = JSON.parse(localStorage.getItem(PHOTO_CACHE_KEY) || '{}') || {};
  } catch {
    cachedPhotos = {};
  }
  localRows.forEach((r) => {
    if (r.photo) cachedPhotos[r.id] = r.photo;
  });
  return rows.map((r) => (r.photo || !cachedPhotos[r.id] ? r : { ...r, photo: cachedPhotos[r.id] }));
}

function stableSyncJson(rows: SimpleTaskRow[]): string {
  return JSON.stringify(
    rows
      .filter((t) => !isSample(t))
      .map((t) => {
        const { photo: _p, ...rest } = t;
        return rest;
      })
  );
}

export function useCloudSync(
  tasks: SimpleTaskRow[],
  setTasks: (rows: SimpleTaskRow[]) => void
): CloudSync {
  const fbConfig = typeof window !== 'undefined' ? window.SHEETTOTASK_FIREBASE : null;
  const fbAvailable = !!(fbConfig && fbConfig.apiKey && fbConfig.projectId);

  const [sheetUrl, setSheetUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(SHEET_URL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [sheetToken, setSheetToken] = useState<string>(() => {
    try {
      return localStorage.getItem(SHEET_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });

  const mode: SyncMode = sheetUrl ? 'sheet' : fbAvailable ? 'firebase' : 'off';
  const [status, setStatus] = useState<SyncStatus>(mode === 'off' ? 'off' : 'loading');
  const [email, setEmail] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fb = useRef<any>(null);
  const userDoc = useRef<any>(null);
  const lastSyncedJson = useRef<string>('');
  const sheetRevRef = useRef<number>(0);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // ---------- 1. GOOGLE SHEET DIY SYNC ----------
  const postToSheet = useCallback(
    async (url: string, token: string, payload: Record<string, unknown>) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...payload, ...(token ? { token } : {}) }),
      });
      if (!res.ok) throw new Error(`Sheet returned HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.error) throw new Error(String(data.error));
      return data as { ok?: boolean; rev?: number; tasks?: SimpleTaskRow[] };
    },
    []
  );

  const pullSheet = useCallback(
    async (url: string, token: string, mergeLocalOnEmpty = false): Promise<boolean> => {
      if (!url) return false;
      try {
        const data = await postToSheet(url, token, { action: 'load' });
        const remote = Array.isArray(data.tasks) ? data.tasks : [];
        if (typeof data.rev === 'number') sheetRevRef.current = data.rev;

        if (mergeLocalOnEmpty && remote.length === 0) {
          const ownLocal = stripPhotosForSheet(tasksRef.current.filter((t) => !isSample(t)));
          if (ownLocal.length > 0) {
            const saved = await postToSheet(url, token, { action: 'save', tasks: ownLocal });
            if (typeof saved.rev === 'number') sheetRevRef.current = saved.rev;
            lastSyncedJson.current = stableSyncJson(tasksRef.current);
            setLastSyncedAt(Date.now());
            setErrorMessage(null);
            setStatus('synced');
            return true;
          }
        }

        const remoteIds = new Set(remote.map((t) => t.id));
        const localUnsynced = tasksRef.current.filter((t) => !isSample(t) && !remoteIds.has(t.id));
        const merged = mergeLocalPhotos(
          remote.length > 0 ? [...remote, ...(mergeLocalOnEmpty ? localUnsynced : [])] : remote,
          tasksRef.current
        );

        const nextJson = stableSyncJson(merged);
        if (nextJson !== stableSyncJson(tasksRef.current)) {
          lastSyncedJson.current = nextJson;
          setTasks(merged);
        } else {
          lastSyncedJson.current = nextJson;
        }
        setLastSyncedAt(Date.now());
        setErrorMessage(null);
        setStatus('synced');
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not reach Google Sheet');
        setStatus('error');
        return false;
      }
    },
    [postToSheet, setTasks]
  );

  // Initial load + polling for Google Sheet mode
  useEffect(() => {
    if (mode !== 'sheet' || !sheetUrl) return;
    let active = true;
    setStatus('loading');
    pullSheet(sheetUrl, sheetToken, true);

    const interval = window.setInterval(() => {
      if (!active || document.hidden) return;
      pullSheet(sheetUrl, sheetToken, false);
    }, POLL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [mode, sheetUrl, sheetToken, pullSheet]);

  // Debounced auto-save to Google Sheet on task changes
  useEffect(() => {
    if (mode !== 'sheet' || !sheetUrl) return;
    const json = stableSyncJson(tasks);
    if (json === lastSyncedJson.current) return;

    setStatus('saving');
    const timer = window.setTimeout(async () => {
      try {
        const cleanTasks = stripPhotosForSheet(tasksRef.current.filter((t) => !isSample(t)));
        lastSyncedJson.current = json;
        const data = await postToSheet(sheetUrl, sheetToken, {
          action: 'save',
          tasks: cleanTasks,
        });
        if (typeof data.rev === 'number') sheetRevRef.current = data.rev;
        setLastSyncedAt(Date.now());
        setErrorMessage(null);
        setStatus('synced');
      } catch (err) {
        lastSyncedJson.current = ''; // allow retry
        setErrorMessage(err instanceof Error ? err.message : 'Save failed — kept on this device');
        setStatus('error');
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [tasks, mode, sheetUrl, sheetToken, postToSheet]);

  // ---------- 2. OPTIONAL FIREBASE SYNC ----------
  useEffect(() => {
    if (mode !== 'firebase' || !fbAvailable || !fbConfig) return;
    let unsubAuth: (() => void) | undefined;
    let unsubDoc: (() => void) | undefined;

    (async () => {
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          load(cdn('app')),
          load(cdn('auth')),
          load(cdn('firestore')),
        ]);
        const app = appMod.initializeApp(fbConfig);
        const auth = authMod.getAuth(app);
        const db = fsMod.getFirestore(app);
        fb.current = { auth, authMod, db, fsMod };

        unsubAuth = authMod.onAuthStateChanged(auth, async (user: any) => {
          unsubDoc?.();
          if (!user) {
            userDoc.current = null;
            setEmail('');
            setStatus('signed-out');
            return;
          }
          setEmail(user.email || '');
          setStatus('loading');
          const ref = fsMod.doc(db, 'users', user.uid);
          userDoc.current = ref;

          const snap = await fsMod.getDoc(ref);
          const remote: SimpleTaskRow[] = snap.exists() ? JSON.parse(snap.data().tasks || '[]') : [];
          const remoteIds = new Set(remote.map((t) => t.id));
          const localOnly = tasksRef.current.filter((t) => !isSample(t) && !remoteIds.has(t.id));
          const merged = [...remote, ...localOnly];
          const json = JSON.stringify(merged);
          if (!snap.exists() || localOnly.length > 0) {
            await fsMod.setDoc(ref, { tasks: json, updatedAt: fsMod.serverTimestamp() });
          }
          lastSyncedJson.current = json;
          setTasks(merged);
          setLastSyncedAt(Date.now());
          setStatus('synced');

          unsubDoc = fsMod.onSnapshot(ref, (s: any) => {
            if (!s.exists() || s.metadata.hasPendingWrites) return;
            const incoming = s.data().tasks || '[]';
            if (incoming === lastSyncedJson.current) return;
            lastSyncedJson.current = incoming;
            setTasks(JSON.parse(incoming));
            setLastSyncedAt(Date.now());
          });
        });
      } catch (err) {
        console.error('SheetToTask sync could not start', err);
        setStatus('error');
      }
    })();

    return () => {
      unsubAuth?.();
      unsubDoc?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, fbAvailable]);

  useEffect(() => {
    if (mode !== 'firebase' || !userDoc.current || !fb.current) return;
    const json = JSON.stringify(tasks);
    if (json === lastSyncedJson.current) return;

    setStatus('saving');
    const timer = window.setTimeout(async () => {
      try {
        const { fsMod } = fb.current;
        lastSyncedJson.current = json;
        await fsMod.setDoc(userDoc.current, { tasks: json, updatedAt: fsMod.serverTimestamp() });
        setLastSyncedAt(Date.now());
        setStatus('synced');
      } catch (err) {
        console.error('SheetToTask save failed', err);
        setStatus('error');
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [tasks, mode]);

  const signIn = useCallback(() => {
    if (!fb.current) return;
    const { auth, authMod } = fb.current;
    authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider()).catch((err: any) => {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setStatus('error');
      }
    });
  }, []);

  const signOut = useCallback(() => {
    if (mode === 'sheet') {
      try {
        localStorage.removeItem(SHEET_URL_KEY);
        localStorage.removeItem(SHEET_TOKEN_KEY);
      } catch {
        /* ignore */
      }
      setSheetUrl('');
      setSheetToken('');
      setStatus(fbAvailable ? 'signed-out' : 'off');
      return;
    }
    if (fb.current) fb.current.authMod.signOut(fb.current.auth);
  }, [mode, fbAvailable]);

  const connectSheet = useCallback(
    async (url: string, token = ''): Promise<boolean> => {
      const clean = url.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(clean)) {
        setErrorMessage('Paste your Apps Script Web App URL (starts with https://script.google.com/macros/s/…/exec).');
        return false;
      }
      setStatus('loading');
      setErrorMessage(null);
      const ok = await pullSheet(clean, token.trim(), true);
      if (ok) {
        try {
          localStorage.setItem(SHEET_URL_KEY, clean);
          if (token.trim()) localStorage.setItem(SHEET_TOKEN_KEY, token.trim());
          else localStorage.removeItem(SHEET_TOKEN_KEY);
        } catch {
          /* ignore */
        }
        setSheetUrl(clean);
        setSheetToken(token.trim());
      }
      return ok;
    },
    [pullSheet]
  );

  const disconnectSheet = useCallback(() => {
    try {
      localStorage.removeItem(SHEET_URL_KEY);
      localStorage.removeItem(SHEET_TOKEN_KEY);
    } catch {
      /* ignore */
    }
    setSheetUrl('');
    setSheetToken('');
    setErrorMessage(null);
    setStatus(fbAvailable ? 'signed-out' : 'off');
  }, [fbAvailable]);

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (mode !== 'sheet' || !sheetUrl) return false;
    setStatus('saving');
    const json = stableSyncJson(tasksRef.current);
    try {
      const cleanTasks = stripPhotosForSheet(tasksRef.current.filter((t) => !isSample(t)));
      const data = await postToSheet(sheetUrl, sheetToken, {
        action: 'save',
        tasks: cleanTasks,
      });
      if (typeof data.rev === 'number') sheetRevRef.current = data.rev;
      lastSyncedJson.current = json;
      setLastSyncedAt(Date.now());
      setErrorMessage(null);
      setStatus('synced');
      return true;
    } catch {
      return pullSheet(sheetUrl, sheetToken, false);
    }
  }, [mode, sheetUrl, sheetToken, postToSheet, pullSheet]);

  return {
    available: true,
    mode,
    status,
    email,
    sheetUrl,
    sheetToken,
    lastSyncedAt,
    errorMessage,
    signIn,
    signOut,
    connectSheet,
    disconnectSheet,
    syncNow,
  };
}
