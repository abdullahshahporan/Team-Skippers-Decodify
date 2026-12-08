/** Global game configuration. Change these and the whole game follows. */

export const GAME = {
  /**
   * Logical size. Height is fixed; width follows the screen's shape (960 to
   * 1280) and is set by src/core/viewport.ts before the game starts.
   */
  WIDTH: 960 as number,
  HEIGHT: 540,
  /** Size of one tile, in pixels. */
  TILE_SIZE: 32,
  /** Physics steps per second. */
  FPS: 60,
  FONT: '"Trebuchet MS", system-ui, sans-serif',
  MONO: 'ui-monospace, "Cascadia Mono", Menlo, monospace',
};

/** Draw order. Higher numbers render on top. */
export const DEPTH = {
  background: -100,
  hills: -50,
  clouds: -40,
  tiles: 0,
  oneway: 1,
  hazards: 5,
  items: 10,
  platforms: 15,
  enemies: 20,
  npcs: 25,
  player: 30,
  effects: 40,
  hud: 100,
  overlay: 200,
} as const;

export const SCENES = {
  BOOT: 'Boot',
  PRELOAD: 'Preload',
  TITLE: 'Title',
  LEVEL_SELECT: 'LevelSelect',
  GAME: 'Game',
  HUD: 'Hud',
  PAUSE: 'Pause',
  RESULT: 'Result',
  SETTINGS: 'Settings',
  STATS: 'Stats',
  LEADERBOARD: 'Leaderboard',
} as const;

export const SAVE_KEY = 'decodify.save.v1';
export const TUNING_KEY = 'decodify.tuning.v1';
export const MUTE_KEY = 'decodify.muted.v1';
export const SETTINGS_KEY = 'decodify.settings.v1';

/** Honour the OS "reduce motion" setting: no camera shake or flash. */
export const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
