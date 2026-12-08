import type { BestEntry, SaveData } from '@/systems/SaveManager';

/**
 * Pure rules for the online account: names, the ranked score, and merging
 * this device's save with the cloud copy. No Phaser, no Firebase, so it is unit tested.
 */

/**
 * Highest score one run can reach: every coin (10) and enemy (walker 100, wisp 150)
 * in 1-1..2-2. firestore.rules uses the same number; a unit test recounts it from the levels.
 */
export const MAX_RUN_SCORE = 2900;

export const NAME_PATTERN = /^[A-Za-z0-9 _-]{3,16}$/;

/** Turns any display name (typed, or from Google) into one the rules accept, or ''. */
export function cleanName(raw: string): string {
  const name = raw
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .trim();
  return NAME_PATTERN.test(name) ? name : '';
}

/** The ranked number: the best score reached in one run (score carries over between levels). */
export function bestScore(data: SaveData): number {
  let best = 0;
  for (const entry of Object.values(data.best)) best = Math.max(best, entry.score);
  return Math.min(best, MAX_RUN_SCORE);
}

/** What is stored in Firestore at players/{uid}. updatedAt is added by the server. */
export interface PlayerDoc {
  name: string;
  score: number;
  unlocked: string[];
  best: Record<string, BestEntry>;
}

const LEVEL_ID = /^[A-Za-z0-9-]{1,16}$/;
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function cleanEntry(raw: unknown): BestEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  if (!isCount(e.coins) || !isCount(e.score)) return null;
  const entry: BestEntry = { coins: e.coins, score: Math.min(e.score, MAX_RUN_SCORE) };
  if (isCount(e.timeMs) && e.timeMs > 0) entry.timeMs = e.timeMs;
  return entry;
}

/** Cloud data is outside our control: keep only well-formed fields. */
export function sanitizeProgress(raw: unknown): Pick<PlayerDoc, 'unlocked' | 'best'> {
  const doc = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const unlocked = Array.isArray(doc.unlocked)
    ? doc.unlocked.filter((id): id is string => typeof id === 'string' && LEVEL_ID.test(id)).slice(0, 20)
    : [];
  const best: Record<string, BestEntry> = {};
  if (doc.best && typeof doc.best === 'object') {
    for (const [id, value] of Object.entries(doc.best as Record<string, unknown>).slice(0, 20)) {
      const entry = cleanEntry(value);
      if (entry && LEVEL_ID.test(id)) best[id] = entry;
    }
  }
  return { unlocked, best };
}

/** Union of unlocks; per level the most coins, highest score and fastest time win. */
export function mergeProgress(local: SaveData, cloud: Pick<PlayerDoc, 'unlocked' | 'best'>): SaveData {
  const best: Record<string, BestEntry> = { ...local.best };
  for (const [id, theirs] of Object.entries(cloud.best)) {
    const mine = best[id];
    if (!mine) {
      best[id] = { ...theirs };
      continue;
    }
    const times = [mine.timeMs, theirs.timeMs].filter((t): t is number => typeof t === 'number' && t > 0);
    best[id] = {
      coins: Math.max(mine.coins, theirs.coins),
      score: Math.max(mine.score, theirs.score),
      ...(times.length > 0 ? { timeMs: Math.min(...times) } : {}),
    };
  }
  return { version: 1, unlocked: [...new Set([...local.unlocked, ...cloud.unlocked])], best };
}

/** True when writing `next` would change nothing (saves a write and the rules' rate limit). */
export function sameDoc(cloud: unknown, next: PlayerDoc): boolean {
  if (!cloud || typeof cloud !== 'object') return false;
  const c = cloud as Record<string, unknown>;
  if (c.name !== next.name || c.score !== next.score) return false;
  const stored = sanitizeProgress(cloud);
  if ([...stored.unlocked].sort().join() !== [...next.unlocked].sort().join()) return false;
  const ids = new Set([...Object.keys(stored.best), ...Object.keys(next.best)]);
  for (const id of ids) {
    const a = stored.best[id];
    const b = next.best[id];
    if (!a || !b || a.coins !== b.coins || a.score !== b.score || a.timeMs !== b.timeMs) return false;
  }
  return true;
}

export function toPlayerDoc(name: string, data: SaveData): PlayerDoc {
  const clean = sanitizeProgress(data);
  return { name, score: bestScore(data), unlocked: clean.unlocked, best: clean.best };
}
