import { describe, expect, it } from 'vitest';
import { approach, clamp, formatTime, tileCenter } from '@/utils/math';

describe('approach', () => {
  it('moves toward the target by at most maxDelta', () => {
    expect(approach(0, 100, 10)).toBe(10);
    expect(approach(95, 100, 10)).toBe(100);
    expect(approach(100, 0, 10)).toBe(90);
  });

  it('does nothing when already at the target', () => {
    expect(approach(50, 50, 10)).toBe(50);
  });
});

describe('clamp', () => {
  it('bounds both ends', () => {
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

describe('tileCenter', () => {
  it('returns the middle of a tile in pixels', () => {
    expect(tileCenter(0, 32)).toBe(16);
    expect(tileCenter(3, 32)).toBe(112);
  });
});

describe('formatTime', () => {
  it('formats minutes, seconds and tenths', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(83_456)).toBe('1:23.4');
    expect(formatTime(600_000)).toBe('10:00.0');
    expect(formatTime(-5)).toBe('0:00.0');
  });
});
