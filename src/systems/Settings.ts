import { SETTINGS_KEY } from '@/config/game';
import { bus } from '@/core/EventBus';

/**
 * Player-facing options, saved in localStorage.
 *
 * Every option is a short list of allowed values, so a corrupt or old save can
 * never put the game in a state the UI cannot show.
 */
export const SETTING_OPTIONS = {
  difficulty: ['easy', 'normal', 'hard'],
  speed: [0.75, 1, 1.25],
  sensitivity: ['low', 'normal', 'high'],
  graphics: ['low', 'medium', 'high'],
  stats: ['off', 'on'],
  touch: ['auto', 'on', 'off'],
} as const;

type Options = typeof SETTING_OPTIONS;
export type SettingKey = keyof Options;
export type SettingsData = { [K in SettingKey]: Options[K][number] };

const isTouchDevice = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

function defaults(): SettingsData {
  return {
    difficulty: 'normal',
    speed: 1,
    sensitivity: 'normal',
    // Phones get lighter effects by default; they can still pick High.
    graphics: isTouchDevice() ? 'medium' : 'high',
    stats: 'off',
    touch: 'auto',
  };
}

export const SETTING_KEYS = Object.keys(SETTING_OPTIONS) as SettingKey[];

/** The live settings. Read them anywhere; change them only with setSetting. */
export const settings: SettingsData = defaults();

/** Keep only stored values that are still allowed. */
export function loadSettings(): void {
  Object.assign(settings, defaults());
  try {
    if (typeof localStorage === 'undefined') return;
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Record<string, unknown>;
    for (const key of SETTING_KEYS) {
      const allowed = SETTING_OPTIONS[key] as readonly unknown[];
      if (allowed.includes(stored[key])) (settings as Record<string, unknown>)[key] = stored[key];
    }
  } catch {
    // A broken settings save must never stop the game from booting.
  }
}

function persist(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota / private-mode errors.
  }
}

export function setSetting<K extends SettingKey>(key: K, value: SettingsData[K]): void {
  if (!(SETTING_OPTIONS[key] as readonly unknown[]).includes(value)) return;
  settings[key] = value;
  persist();
  bus.emit('settings:changed', { key });
}

/** Step an option left (-1) or right (+1), wrapping around. */
export function cycleSetting(key: SettingKey, dir: 1 | -1): void {
  const options = SETTING_OPTIONS[key] as readonly SettingsData[SettingKey][];
  const index = options.indexOf(settings[key]);
  const next = options[(index + dir + options.length) % options.length];
  setSetting(key, next as never);
}

export function resetSettings(): void {
  Object.assign(settings, defaults());
  persist();
  bus.emit('settings:changed', { key: 'all' });
}

/* ------------------------------------------------- what the values mean */

const DIFFICULTY = {
  easy: { lives: 5, enemySpeed: 0.75 },
  normal: { lives: 3, enemySpeed: 1 },
  hard: { lives: 2, enemySpeed: 1.25 },
} as const;

export function difficultyRules(): { lives: number; enemySpeed: number } {
  return DIFFICULTY[settings.difficulty];
}

/** Multiplies run/air acceleration: how fast the hero reaches full speed. */
export function controlScale(): number {
  return { low: 0.6, normal: 1, high: 1.6 }[settings.sensitivity];
}

/** Share of particles to spawn. Low spawns none. */
export function particleScale(): number {
  return { low: 0, medium: 0.5, high: 1 }[settings.graphics];
}

export function touchControlsWanted(): boolean {
  return settings.touch === 'on' || (settings.touch === 'auto' && isTouchDevice());
}

loadSettings();
