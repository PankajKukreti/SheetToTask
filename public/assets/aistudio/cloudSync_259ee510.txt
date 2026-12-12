import { useCallback, useEffect, useRef, useState } from 'react';
import type { SimpleTaskRow } from '../types';

// Optional cloud sync with Firebase.
// It only switches on when public/firebase-config.js has a config filled in.
// Without it, tasks simply stay in this browser (localStorage).
//
// Storage: one Firestore document per user at users/{uid} with the task list as JSON.
// The security rules (firestore.rules) let each signed-in user read and write only their own document.

const FIREBASE_VERSION = '10.12.2';
const cdn = (name: string) => `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-${name}.js`;
// Loaded from Google's CDN at runtime, only when sync is configured
const load = (url: string): Promise<any> => import(/* @vite-ignore */ url);

declare global {
  interface Window {
    SHEETTOTASK_FIREBASE?: Record<string, string> | null;
  }
}

export type SyncStatus = 'off' | 'signed-out' | 'loading' | 'synced' | 'saving' | 'error';

export interface CloudSync {
  available: boolean;
  status: SyncStatus;
  email: string;
  signIn: () => void;
  signOut: () => void;
}

const isSample = (t: SimpleTaskRow) => t.id.startsWith('s-');

export function useCloudSync(
  tasks: SimpleTaskRow[],
  setTasks: (rows: SimpleTaskRow[]) => void
): CloudSync {
  const config = typeof window !== 'undefined' ? window.SHEETTOTASK_FIREBASE : null;
  const available = !!(config && config.apiKey && config.projectId);

  const [status, setStatus] = useState<SyncStatus>(available ? 'loading' : 'off');
  const [email, setEmail] = useState('');
  const fb = useRef<any>(null); // { auth, authMod, db, fsMod }
  const userDoc = useRef<any>(null);
  const lastSynced = useRef<string>(''); // JSON last read from / written to the cloud
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // Start Firebase and listen for sign-in
  useEffect(() => {
    if (!available) return;
    let unsubAuth: (() => void) | undefined;
    let unsubDoc: (() => void) | undefined;
    (async () => {
      try {
        const [appMod, authMod, fsMod] = await Promise.all([load(cdn('app')), load(cdn('auth')), load(cdn('firestore'))]);
        const app = appMod.initializeApp(config);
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

          // First load: cloud tasks + any tasks made on this device before signing in
          const snap = await fsMod.getDoc(ref);
          const remote: SimpleTaskRow[] = snap.exists() ? JSON.parse(snap.data().tasks || '[]') : [];
          const remoteIds = new Set(remote.map((t) => t.id));
          const localOnly = tasksRef.current.filter((t) => !isSample(t) && !remoteIds.has(t.id));
          const merged = [...remote, ...localOnly];
          const json = JSON.stringify(merged);
          if (!snap.exists() || localOnly.length > 0) {
            await fsMod.setDoc(ref, { tasks: json, updatedAt: fsMod.serverTimestamp() });
          }
          lastSynced.current = json;
          setTasks(merged);
          setStatus('synced');

          // Live updates from other devices
          unsubDoc = fsMod.onSnapshot(ref, (s: any) => {
            if (!s.exists() || s.metadata.hasPendingWrites) return;
            const incoming = s.data().tasks || '[]';
            if (incoming === lastSynced.current) return;
            lastSynced.current = incoming;
            setTasks(JSON.parse(incoming));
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
  }, [available]);

  // Save changes to the cloud (short delay so quick edits are sent together)
  useEffect(() => {
    if (!userDoc.current || !fb.current) return;
    const json = JSON.stringify(tasks);
    if (json === lastSynced.current) return;
    setStatus('saving');
    const timer = window.setTimeout(async () => {
      try {
        const { fsMod } = fb.current;
        lastSynced.current = json;
        await fsMod.setDoc(userDoc.current, { tasks: json, updatedAt: fsMod.serverTimestamp() });
        setStatus('synced');
      } catch (err) {
        console.error('SheetToTask save failed', err);
        setStatus('error');
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [tasks]);

  const signIn = useCallback(() => {
    if (!fb.current) return;
    const { auth, authMod } = fb.current;
    authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider()).catch((err: any) => {
      if (err?.code !== 'auth/popup-closed-by-user') {
        console.error(err);
        setStatus('error');
      }
    });
  }, []);

  const signOut = useCallback(() => {
    if (!fb.current) return;
    fb.current.authMod.signOut(fb.current.auth);
  }, []);

  return { available, status, email, signIn, signOut };
}
