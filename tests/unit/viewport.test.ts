import { describe, expect, it } from 'vitest';
import { fitWidth, fitZoom } from '@/utils/viewportMath';

describe('viewport sizing', () => {
  it('fills wide screens with more world, within 960..1280', () => {
    expect(fitWidth(1920, 1080)).toBe(960);
    expect(fitWidth(1912, 914)).toBe(1130);
    expect(fitWidth(844, 390)).toBe(1168);
    expect(fitWidth(3440, 1000)).toBe(1280);
    expect(fitWidth(1024, 768)).toBe(960);
  });

  it('measures a portrait phone as landscape', () => {
    expect(fitWidth(390, 844)).toBe(fitWidth(844, 390));
  });

  it('renders at screen pixels, capped by graphics quality', () => {
    // 1080p monitor, 16:9 window: 2x is the native size.
    expect(fitZoom(1920, 1080, 1, 960, 'high')).toBe(2);
    expect(fitZoom(1920, 1080, 1, 960, 'medium')).toBe(1.5);
    expect(fitZoom(1920, 1080, 1, 960, 'low')).toBe(1);
    // Small window never goes below 1x.
    expect(fitZoom(800, 450, 1, 960, 'high')).toBe(1);
    // Window 1912x914 at 110% zoom.
    expect(fitZoom(1912, 914, 1.1, 1130, 'high')).toBeCloseTo(1.86, 2);
  });
});
