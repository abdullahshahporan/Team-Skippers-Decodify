import { GAME } from '@/config/game';

/** Pure sizing maths for src/core/viewport.ts (no Phaser, so it is unit-tested). */

const MIN_WIDTH = 960;
const MAX_WIDTH = 1280;
/** Render scale cap per Graphics setting. Low keeps the classic 1x canvas. */
const ZOOM_CAP = { low: 1, medium: 1.5, high: 2 } as const;

export type Quality = keyof typeof ZOOM_CAP;

/** Current render scale. Read by cameras and new Text objects. */
export const view = { zoom: 1 };

/** Logical width for a screen. Portrait screens are measured as landscape (rotate prompt). */
export function fitWidth(screenW: number, screenH: number): number {
  const aspect = Math.max(screenW, screenH) / Math.max(1, Math.min(screenW, screenH));
  const width = Math.round((GAME.HEIGHT * aspect) / 2) * 2;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));
}

/** Render scale: physical pixels per logical pixel, between 1 and the quality cap. */
export function fitZoom(screenW: number, screenH: number, dpr: number, width: number, quality: Quality): number {
  const landscapeW = Math.max(screenW, screenH);
  const landscapeH = Math.min(screenW, screenH);
  const cssScale = Math.min(landscapeW / width, landscapeH / GAME.HEIGHT);
  // Exact, so the canvas matches the screen pixel for pixel (no resampling blur).
  return Math.min(ZOOM_CAP[quality], Math.max(1, cssScale * dpr));
}
