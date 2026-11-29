import { describe, expect, it } from 'vitest';
import { normalizeSamples, peakAmplitude, zzfxConfig, zzfxSamples } from '../../src/audio/zzfx';

describe('zzfxSamples', () => {
  it('renders a non-silent buffer for a simple recipe', () => {
    const samples = zzfxSamples([
      1, 0, 440, 0, 0.02, 0.1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);

    expect(samples.length).toBeGreaterThan(0);
    expect(peakAmplitude(samples)).toBeGreaterThan(0);
  });

  it('is deterministic when the randomness parameter is zero', () => {
    const recipe = [1, 0, 600, 0, 0.02, 0.08, 1, 1.5, -4, 0, 0, 0, 0, 0.2, 0, 0, 0, 0.6, 0, 0, 900];
    const first = zzfxSamples(recipe);
    const second = zzfxSamples(recipe);

    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it('honours the requested sample rate', () => {
    const recipe = [1, 0, 440, 0, 0.05, 0.1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const at22k = zzfxSamples(recipe, 22_050);
    const at44k = zzfxSamples(recipe, 44_100);

    expect(at22k.length).toBeGreaterThan(0);
    expect(at44k.length).toBeGreaterThan(at22k.length);
  });

  it('falls back to the default rate for garbage input', () => {
    const recipe = [1, 0, 440, 0, 0.02, 0.05, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    expect(zzfxSamples(recipe, Number.NaN).length).toBeGreaterThan(0);
    expect(zzfxSamples(recipe, 0).length).toBeGreaterThan(0);
    expect(zzfxSamples(recipe, Number.POSITIVE_INFINITY).length).toBeGreaterThan(0);
  });

  it('returns an empty buffer when the envelope has no length', () => {
    // A negative release outweighs the minimum attack, so the length is 0.
    expect(zzfxSamples([1, 0, 440, 0, 0, -1]).length).toBe(0);
  });
});

describe('normalizeSamples', () => {
  it('scales the loudest sample to the target peak', () => {
    const normalized = normalizeSamples(new Float32Array([-0.5, 0.25, 0]), 0.9);

    expect(peakAmplitude(normalized)).toBeCloseTo(0.9, 6);
    expect(normalized[0]).toBeCloseTo(-0.9, 6);
    expect(normalized[1]).toBeCloseTo(0.45, 6);
  });

  it('leaves silence silent', () => {
    const normalized = normalizeSamples(new Float32Array([0, 0, 0]), 0.9);

    expect(peakAmplitude(normalized)).toBe(0);
  });

  it('clamps the requested peak into 0..1', () => {
    expect(peakAmplitude(normalizeSamples(new Float32Array([0.2, -0.4]), 7))).toBeCloseTo(1, 6);
    expect(peakAmplitude(normalizeSamples(new Float32Array([0.2, -0.4]), -3))).toBe(0);
  });

  it('does not mutate the input buffer', () => {
    const input = new Float32Array([0.2, -0.4]);
    const output = normalizeSamples(input, 0.9);

    expect(input[0]).toBeCloseTo(0.2, 6);
    expect(input[1]).toBeCloseTo(-0.4, 6);
    expect(output).not.toBe(input);
  });

  it('keeps the default normalized peak below full scale', () => {
    expect(zzfxConfig.normalizedPeak).toBeGreaterThan(0);
    expect(zzfxConfig.normalizedPeak).toBeLessThan(1);
  });
});
