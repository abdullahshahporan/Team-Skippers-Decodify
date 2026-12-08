import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_LINE_LENGTH,
  consultOracle,
  deathBucket,
  fallbackLines,
  sanitizeLines,
  type OracleContext,
} from '@/ai/oracle';

const ctx = (deaths: number): OracleContext => ({
  levelId: '2-1',
  levelName: 'Handshake',
  deaths,
  coins: 0,
  usesPhase: true,
});
const script = { greet: ['Hello.', 'Press X.', 'Good luck.'], hints: ['Flip in the air.'] };

describe('oracle', () => {
  it('buckets deaths', () => {
    expect(deathBucket(0)).toBe(0);
    expect(deathBucket(2)).toBe(1);
    expect(deathBucket(3)).toBe(2);
  });

  it('sanitizes model output: strips markdown, drops empty and long lines, caps at 3', () => {
    const long = 'x'.repeat(MAX_LINE_LENGTH + 1);
    expect(sanitizeLines(['**Bold**  line', '', long, 'two', 'three', 'four'])).toEqual([
      'Bold line',
      'two',
      'three',
    ]);
  });

  it('returns null when nothing usable is left, so the caller falls back', () => {
    expect(sanitizeLines(null)).toBeNull();
    expect(sanitizeLines(['', '   ', '#'])).toBeNull();
  });

  it('offline lines: greet, then encourage, then authored hints', () => {
    expect(fallbackLines(ctx(0), script)).toEqual(script.greet);
    expect(fallbackLines(ctx(1), script)[0]).toContain('1 crash');
    expect(fallbackLines(ctx(4), script)).toEqual(script.hints);
    expect(fallbackLines(ctx(0), { greet: [], hints: [] }).length).toBeGreaterThan(0);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('does not touch the network when no AI key is configured', async () => {
    vi.stubEnv('VITE_AI_API_KEY', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(consultOracle(ctx(0), script)).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns null (authored fallback) when the gateway answers with an error', async () => {
    vi.stubEnv('VITE_AI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    await expect(consultOracle(ctx(1), script)).resolves.toBeNull();
  });
});
