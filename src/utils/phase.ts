import type { Phase, TileKind } from '../types';

/** Pixel rectangle, e.g. an Arcade body's bounds. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function phaseKind(phase: Phase): TileKind {
  return phase === 'A' ? 'phaseA' : 'phaseB';
}

export function otherPhase(phase: Phase): Phase {
  return phase === 'A' ? 'B' : 'A';
}

/**
 * True when any tile under `rect` is of `kind`.
 *
 * Used to refuse a phase flip that would make a block appear inside the
 * player. The 1px inset means merely touching a tile edge (standing on it,
 * leaning on it) does not count as being inside it.
 */
export function rectTouchesKind(
  kindAt: (col: number, row: number) => TileKind | null,
  rect: Rect,
  tileSize: number,
  kind: TileKind,
): boolean {
  const col0 = Math.floor((rect.left + 1) / tileSize);
  const col1 = Math.floor((rect.right - 1) / tileSize);
  const row0 = Math.floor((rect.top + 1) / tileSize);
  const row1 = Math.floor((rect.bottom - 1) / tileSize);
  for (let row = row0; row <= row1; row++) {
    for (let col = col0; col <= col1; col++) {
      if (kindAt(col, row) === kind) return true;
    }
  }
  return false;
}
