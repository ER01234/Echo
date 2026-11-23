import { describe, expect, it } from 'vitest';
import { hud } from '../../src/data/hud';
import { formatClock } from '../../src/ui/format';

describe('formatClock', () => {
  it('formats whole and partial seconds as m:ss', () => {
    expect(formatClock(45)).toBe('0:45');
    expect(formatClock(60)).toBe('1:00');
    expect(formatClock(125)).toBe('2:05');
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(1)).toBe('0:01');
  });

  it('rounds partial seconds up so the start value shows', () => {
    expect(formatClock(44.2)).toBe('0:45');
    expect(formatClock(59.5)).toBe('1:00');
    expect(formatClock(0.01)).toBe('0:01');
  });

  it('treats zero, negative and invalid values as 0:00', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('0:00');
    expect(formatClock(Number.NEGATIVE_INFINITY)).toBe('0:00');
  });

  it('pads the seconds part', () => {
    expect(formatClock(61)).toBe('1:01');
    expect(formatClock(9)).toBe('0:09');
  });
});

describe('hud data', () => {
  it('defines non-empty labels and positive layout values', () => {
    expect(hud.hpLabel.length).toBeGreaterThan(0);
    expect(hud.shardsLabel.length).toBeGreaterThan(0);
    expect(hud.margin).toBeGreaterThan(0);
    expect(hud.barWidth).toBeGreaterThan(0);
    expect(hud.barHeight).toBeGreaterThan(0);
    expect(hud.barOffsetY).toBeGreaterThan(0);
  });
});
