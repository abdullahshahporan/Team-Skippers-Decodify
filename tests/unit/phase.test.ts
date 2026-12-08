import { describe, expect, it } from 'vitest';
import { otherPhase, phaseKind, rectTouchesKind } from '@/utils/phase';
import type { TileKind } from '@/types';

// 4x3 grid, 32px tiles. Row 1: an A tile at col 1, a B tile at col 2.
const GRID: (TileKind | null)[][] = [
  [null, null, null, null],
  [null, 'phaseA', 'phaseB', null],
  ['solid', 'solid', 'solid', 'solid'],
];
const kindAt = (col: number, row: number) => GRID[row]?.[col] ?? null;

describe('phase helpers', () => {
  it('maps phases to tile kinds and flips', () => {
    expect(phaseKind('A')).toBe('phaseA');
    expect(phaseKind('B')).toBe('phaseB');
    expect(otherPhase('A')).toBe('B');
    expect(otherPhase('B')).toBe('A');
  });

  it('detects a body inside an incoming phase tile', () => {
    const insideB = { left: 70, top: 36, right: 86, bottom: 60 };
    expect(rectTouchesKind(kindAt, insideB, 32, 'phaseB')).toBe(true);
    expect(rectTouchesKind(kindAt, insideB, 32, 'phaseA')).toBe(false);
  });

  it('detects a body straddling two tiles', () => {
    const straddle = { left: 56, top: 36, right: 72, bottom: 60 };
    expect(rectTouchesKind(kindAt, straddle, 32, 'phaseA')).toBe(true);
    expect(rectTouchesKind(kindAt, straddle, 32, 'phaseB')).toBe(true);
  });

  it('ignores a body that only touches a tile edge', () => {
    // Standing exactly on top of the A tile (bottom == its top edge at y=32).
    const onTop = { left: 36, top: 8, right: 52, bottom: 32 };
    expect(rectTouchesKind(kindAt, onTop, 32, 'phaseA')).toBe(false);
    // Leaning on its right side (left == its right edge at x=64).
    const beside = { left: 64, top: 36, right: 80, bottom: 60 };
    expect(rectTouchesKind(kindAt, beside, 32, 'phaseA')).toBe(false);
  });

  it('treats out-of-bounds as empty', () => {
    const offMap = { left: -100, top: -100, right: -80, bottom: -76 };
    expect(rectTouchesKind(kindAt, offMap, 32, 'phaseA')).toBe(false);
  });
});
