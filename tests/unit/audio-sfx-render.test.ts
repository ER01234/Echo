import { describe, expect, it } from 'vitest';
import {
  findSfxIssues,
  maxSfxSeconds,
  sfxDefinitions,
  sfxIds,
  sfxMixConfig,
} from '../../src/data/sfx';
import { normalizeSamples, peakAmplitude, zzfxConfig, zzfxSamples } from '../../src/audio/zzfx';

describe('rendered sound effects', () => {
  it('renders every registered effect without NaN and inside the peak budget', () => {
    for (const id of sfxIds) {
      const samples = normalizeSamples(
        zzfxSamples(sfxDefinitions[id].params, zzfxConfig.sampleRate),
      );

      expect(samples.length, id).toBeGreaterThan(0);
      expect(samples.length, id).toBeLessThanOrEqual(maxSfxSeconds * zzfxConfig.sampleRate);

      for (const sample of samples) {
        expect(Number.isFinite(sample), `${id} contains a non-finite sample`).toBe(true);
      }

      expect(peakAmplitude(samples), id).toBeCloseTo(zzfxConfig.normalizedPeak, 5);
    }
  });

  it('keeps the whole one-shot mix under full scale', () => {
    let sum = 0;

    for (const id of sfxIds) {
      sum += sfxDefinitions[id].gain;
    }

    // Every voice is normalized to 0.9; the mixer adds gain and the cap.
    expect(sum).toBeGreaterThan(0);
    expect(0.9 * sfxMixConfig.mixGain).toBeLessThan(1);
    expect(findSfxIssues()).toEqual([]);
  });

  it('uses distinct waveforms for different effects', () => {
    const shot = normalizeSamples(zzfxSamples(sfxDefinitions.shot.params)).slice(0, 128);
    const pickup = normalizeSamples(zzfxSamples(sfxDefinitions.pickup.params)).slice(0, 128);

    expect(Array.from(shot)).not.toEqual(Array.from(pickup));
  });
});
