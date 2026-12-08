import { bus } from '@/core/EventBus';
import type { Account, FirebaseConfig } from './firebase';

/**
 * The light front door to accounts and the leaderboard. Firebase itself is only
 * downloaded on demand (import()), so players who never open it never load it.
 */

type FirebaseModule = typeof import('./firebase');

/** Remembers "this device was signed in" so the session is restored at start-up. */
const SIGNED_IN_KEY = 'decodify.account.v1';

let loading: Promise<FirebaseModule> | null = null;
let current: Account | null = null;
const listeners = new Set<(account: Account | null) => void>();

function env(key: string): string {
  const value: unknown = import.meta.env?.[key];
  return typeof value === 'string' ? value : '';
}

function config(): FirebaseConfig {
  return {
    apiKey: env('VITE_FIREBASE_API_KEY'),
    authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: env('VITE_FIREBASE_PROJECT_ID'),
    appId: env('VITE_FIREBASE_APP_ID'),
  };
}

/** Accounts exist only in builds made with the Firebase config. */
export function onlineEnabled(): boolean {
  const c = config();
  return Boolean(c.apiKey && c.authDomain && c.projectId && c.appId);
}

function remember(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // Private mode: the session just is not restored automatically.
  }
}

export function loadOnline(): Promise<FirebaseModule> {
  if (!loading) {
    loading = import('./firebase').then((firebase) => {
      firebase.start(config(), (account) => {
        // Every sync re-reports the account; only a real change reaches listeners.
        if (account?.uid === current?.uid && account?.name === current?.name) return;
        current = account;
        remember(account !== null);
        listeners.forEach((listener) => listener(account));
      });
      return firebase;
    });
    // A failed download (offline) may be retried later.
    loading.catch(() => (loading = null));
  }
  return loading;
}

export function account(): Account | null {
  return current;
}

export function onAccountChange(listener: (account: Account | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Call once at start-up: restores a saved session and uploads progress after each clear. */
export function initOnline(): void {
  if (!onlineEnabled()) return;
  let wasSignedIn = false;
  try {
    wasSignedIn = localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    // ignore
  }
  if (wasSignedIn) void loadOnline().catch(() => {});

  bus.on('level:complete', () => {
    if (!current) return;
    void loadOnline()
      .then((firebase) => firebase.sync())
      .catch((error) => console.warn('[online] could not save progress', error));
  });
}

export type { Account, Board, BoardRow } from './firebase';
