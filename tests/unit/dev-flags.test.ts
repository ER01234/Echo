import { describe, expect, it } from 'vitest';
import { devSpeed, flagEnabled, isBotEnabled, parseSpeedFlag } from '../../src/ui/dev-flags';

describe('parseSpeedFlag', () => {
  it('defaults to normal speed', () => {
    expect(parseSpeedFlag('')).toBe(devSpeed.default);
    expect(parseSpeedFlag('?')).toBe(devSpeed.default);
    expect(parseSpeedFlag('?foo=1')).toBe(devSpeed.default);
    expect(parseSpeedFlag('?speed=')).toBe(devSpeed.default);
    expect(parseSpeedFlag('?speed=abc')).toBe(devSpeed.default);
    expect(parseSpeedFlag('?speed=Infinity')).toBe(devSpeed.default);
  });

  it('reads an integer multiplier', () => {
    expect(parseSpeedFlag('?speed=1')).toBe(1);
    expect(parseSpeedFlag('?speed=4')).toBe(4);
    expect(parseSpeedFlag('?speed=4&bot=1')).toBe(4);
  });

  it('rounds fractions to the nearest step', () => {
    expect(parseSpeedFlag('?speed=2.4')).toBe(2);
    expect(parseSpeedFlag('?speed=2.6')).toBe(3);
  });

  it('clamps out-of-range values instead of ignoring the flag', () => {
    expect(parseSpeedFlag('?speed=0')).toBe(devSpeed.min);
    expect(parseSpeedFlag('?speed=-3')).toBe(devSpeed.min);
    expect(parseSpeedFlag('?speed=99')).toBe(devSpeed.max);
  });
});

describe('isBotEnabled', () => {
  it('is off by default', () => {
    expect(isBotEnabled('')).toBe(false);
    expect(isBotEnabled('?speed=4')).toBe(false);
  });

  it('turns on for a present switch', () => {
    expect(isBotEnabled('?bot=1')).toBe(true);
    expect(isBotEnabled('?bot')).toBe(true);
    expect(isBotEnabled('?bot=true')).toBe(true);
    expect(isBotEnabled('?speed=4&bot=1')).toBe(true);
  });

  it('turns off for an explicit false value', () => {
    expect(isBotEnabled('?bot=0')).toBe(false);
    expect(isBotEnabled('?bot=false')).toBe(false);
    expect(isBotEnabled('?bot=%20FALSE%20')).toBe(false);
  });
});

describe('flagEnabled', () => {
  it('applies the same rule to any switch name', () => {
    expect(flagEnabled('?debug=1', 'debug')).toBe(true);
    expect(flagEnabled('?debug=0', 'debug')).toBe(false);
    expect(flagEnabled('?debug=1', 'bot')).toBe(false);
  });
});
