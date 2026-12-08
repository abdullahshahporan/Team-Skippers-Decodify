import { describe, expect, it } from 'vitest';
import level11 from '@/levels/world1/1-1.json';
import level12 from '@/levels/world1/1-2.json';
import level21 from '@/levels/world2/2-1.json';
import level22 from '@/levels/world2/2-2.json';
import {
  MAX_RUN_SCORE,
  bestScore,
  cleanName,
  mergeProgress,
  sameDoc,
  sanitizeProgress,
  toPlayerDoc,
} from '@/online/progress';
import type { SaveData } from '@/systems/SaveManager';

const POINTS: Record<string, number> = { coin: 10, 'enemy.walker': 100, 'enemy.wisp': 150 };

const saveOf = (best: SaveData['best'], unlocked = ['1-1']): SaveData => ({ version: 1, unlocked, best });

describe('online progress', () => {
  it('MAX_RUN_SCORE matches every coin and enemy in the levels (and firestore.rules)', () => {
    let total = 0;
    for (const level of [level11, level12, level21, level22]) {
      for (const object of level.objects) total += POINTS[object.type] ?? 0;
    }
    expect(MAX_RUN_SCORE).toBe(total);
  });

  it('cleanName keeps safe names and rejects short ones', () => {
    expect(cleanName('  Asif   Zaman ')).toBe('Asif Zaman');
    expect(cleanName('<b>neo</b>!!')).toBe('bneob');
    expect(cleanName('a very long player name here')).toBe('a very long play');
    expect(cleanName('ab')).toBe('');
    expect(cleanName('আসিফ')).toBe('');
  });

  it('bestScore is the highest run score, capped', () => {
    expect(bestScore(saveOf({}))).toBe(0);
    expect(bestScore(saveOf({ '1-1': { coins: 3, score: 230 }, '1-2': { coins: 9, score: 810 } }))).toBe(810);
    expect(bestScore(saveOf({ '1-1': { coins: 3, score: 99999 } }))).toBe(MAX_RUN_SCORE);
  });

  it('mergeProgress keeps the best of both sides', () => {
    const local = saveOf({ '1-1': { coins: 5, score: 300, timeMs: 40000 } }, ['1-1', '1-2']);
    const cloud = {
      unlocked: ['1-1', '2-1'],
      best: { '1-1': { coins: 7, score: 250, timeMs: 35000 }, '2-1': { coins: 1, score: 90 } },
    };
    const merged = mergeProgress(local, cloud);
    expect(merged.unlocked.sort()).toEqual(['1-1', '1-2', '2-1']);
    expect(merged.best['1-1']).toEqual({ coins: 7, score: 300, timeMs: 35000 });
    expect(merged.best['2-1']).toEqual({ coins: 1, score: 90 });
  });

  it('sanitizeProgress drops malformed cloud data', () => {
    const clean = sanitizeProgress({
      unlocked: ['1-1', 42, 'bad id!'],
      best: { '1-1': { coins: 2, score: 50 }, '1-2': { coins: -1, score: 5 }, x: 'nope' },
    });
    expect(clean.unlocked).toEqual(['1-1']);
    expect(clean.best).toEqual({ '1-1': { coins: 2, score: 50 } });
    expect(sanitizeProgress(null)).toEqual({ unlocked: [], best: {} });
  });

  it('sameDoc spots when a write would change nothing', () => {
    const doc = toPlayerDoc('Neo', saveOf({ '1-1': { coins: 2, score: 50, timeMs: 9000 } }));
    expect(sameDoc({ ...doc, updatedAt: 'server time' }, doc)).toBe(true);
    expect(sameDoc({ ...doc, name: 'Trinity' }, doc)).toBe(false);
    expect(sameDoc({ ...doc, best: {} }, doc)).toBe(false);
    expect(sameDoc(null, doc)).toBe(false);
  });
});
