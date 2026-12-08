import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth';
import {
  collection,
  doc,
  getCount,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore/lite';
import { save } from '@/systems/SaveManager';
import { MAX_RUN_SCORE, bestScore, cleanName, mergeProgress, sameDoc, sanitizeProgress, toPlayerDoc } from './progress';

/**
 * Everything that touches Firebase. Loaded with import() only when the player
 * opens the leaderboard or was signed in before, so single-player never pays for it.
 */

export interface Account {
  uid: string;
  name: string;
}

export interface BoardRow {
  uid: string;
  name: string;
  score: number;
}

export interface Board {
  top: BoardRow[];
  total: number;
  me: { rank: number; score: number } | null;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

let auth: Auth;
let db: Firestore;
let notify: (account: Account | null) => void = () => {};
/** Name typed on the sign-up form; used once by the first sync after the account exists. */
let pendingName = '';
let queue: Promise<void> = Promise.resolve();

const PLAYERS = 'players';
const fallbackName = (uid: string): string => `Player-${uid.slice(0, 5)}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function start(config: FirebaseConfig, onChange: (account: Account | null) => void): void {
  notify = onChange;
  const app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      notify(null);
      return;
    }
    notify({ uid: user.uid, name: cleanName(user.displayName ?? '') || fallbackName(user.uid) });
    void sync().catch((error) => console.warn('[online] sync failed', error));
  });
}

/** Resolves once Firebase knows whether a saved session exists. */
export function ready(): Promise<void> {
  return auth.authStateReady();
}

export async function signUp(name: string, email: string, password: string): Promise<void> {
  pendingName = name;
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName: name });
  await sync();
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password);
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider());
}

export function resetPassword(email: string): Promise<void> {
  return sendPasswordResetEmail(auth, email);
}

export function signOutUser(): Promise<void> {
  return signOut(auth);
}

/**
 * Merge this device's progress with the cloud copy, keep the merge on both sides.
 * Calls are queued so two syncs never race each other.
 */
export function sync(): Promise<void> {
  const run = queue.then(syncNow);
  queue = run.catch(() => {});
  return run;
}

async function syncNow(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const ref = doc(db, PLAYERS, user.uid);
  const snap = await getDoc(ref);
  const cloud: unknown = snap.exists() ? snap.data() : null;

  const merged = cloud ? mergeProgress(save.snapshot, sanitizeProgress(cloud)) : save.snapshot;
  save.replace(merged);

  const storedName = cloud && typeof cloud === 'object' ? String((cloud as { name?: unknown }).name ?? '') : '';
  const name = cleanName(pendingName) || cleanName(storedName) || cleanName(user.displayName ?? '') || fallbackName(user.uid);
  pendingName = '';
  notify({ uid: user.uid, name });

  const next = toPlayerDoc(name, merged);
  if (sameDoc(cloud, next)) return;
  const write = () => setDoc(ref, { ...next, updatedAt: serverTimestamp() });
  try {
    await write();
  } catch {
    // The rules allow one write every 2 s; one late retry covers two quick level clears.
    await wait(2500);
    await write();
  }
}

export async function leaderboard(): Promise<Board> {
  const players = collection(db, PLAYERS);
  const user = auth.currentUser;
  const myScore = bestScore(save.snapshot);
  const [top, total, above] = await Promise.all([
    getDocs(query(players, orderBy('score', 'desc'), limit(10))),
    getCount(players),
    user ? getCount(query(players, where('score', '>', myScore))) : Promise.resolve(null),
  ]);
  return {
    top: top.docs.map((d) => {
      const data = d.data();
      const score = Number(data.score);
      return {
        uid: d.id,
        name: cleanName(String(data.name ?? '')) || 'Player',
        score: Number.isInteger(score) ? Math.min(Math.max(score, 0), MAX_RUN_SCORE) : 0,
      };
    }),
    total: total.data().count,
    me: user && above ? { rank: above.data().count + 1, score: myScore } : null,
  };
}
