import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_KEY } from '@/config/game';
import { bus } from '@/core/EventBus';
import { GameState } from '@/systems/GameState';
import {
  cycleSetting,
  difficultyRules,
  loadSettings,
  resetSettings,
  setSetting,
  settings,
} from '@/systems/Settings';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe('settings', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => {
    vi.unstubAllGlobals();
    bus.clear();
  });

  it('loads valid stored values and ignores invalid or unknown ones', () => {
    vi.stubGlobal(
      'localStorage',
      fakeStorage({
        [SETTINGS_KEY]: JSON.stringify({ difficulty: 'hard', speed: 9, graphics: 'ultra', evil: 1 }),
      }),
    );
    loadSettings();
    expect(settings.difficulty).toBe('hard');
    expect(settings.speed).toBe(1);
    expect(settings.graphics).toBe('high');
    expect('evil' in settings).toBe(false);
  });

  it('survives corrupt JSON', () => {
    vi.stubGlobal('localStorage', fakeStorage({ [SETTINGS_KEY]: '{not json' }));
    expect(() => loadSettings()).not.toThrow();
    expect(settings.difficulty).toBe('normal');
  });

  it('cycles with wrap-around, persists, and announces the change', () => {
    loadSettings();
    const seen: unknown[] = [];
    bus.onAny((event, payload) => seen.push([event, payload]));
    cycleSetting('speed', 1);
    expect(settings.speed).toBe(1.25);
    cycleSetting('speed', 1);
    expect(settings.speed).toBe(0.75);
    cycleSetting('speed', -1);
    expect(settings.speed).toBe(1.25);
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').speed).toBe(1.25);
    expect(seen).toContainEqual(['settings:changed', { key: 'speed' }]);
  });

  it('rejects values outside the allowed list', () => {
    loadSettings();
    setSetting('difficulty', 'nightmare' as never);
    expect(settings.difficulty).toBe('normal');
  });

  it('difficulty sets the hearts of a new run', () => {
    setSetting('difficulty', 'easy');
    expect(difficultyRules().lives).toBe(5);
    const state = new GameState();
    state.startRun('1-1');
    expect(state.lives).toBe(5);
    expect(state.maxLives).toBe(5);
    resetSettings();
    state.startRun('1-1');
    expect(state.lives).toBe(3);
  });
});
