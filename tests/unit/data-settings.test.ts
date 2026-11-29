import { describe, expect, it } from 'vitest';
import {
  adjustVolume,
  audioSettingsConfig,
  createDefaultAudioSettings,
  effectiveVolume,
  formatVolume,
  normalizeVolume,
  sanitizeAudioSettings,
  toggleMute,
  volumeSegments,
} from '../../src/data/settings';

describe('audio settings data', () => {
  it('starts with music a little quieter than the effects', () => {
    const settings = createDefaultAudioSettings();

    expect(settings.muted).toBe(false);
    expect(settings.musicVolume).toBe(audioSettingsConfig.defaultMusicVolume);
    expect(settings.sfxVolume).toBe(audioSettingsConfig.defaultSfxVolume);
    expect(settings.musicVolume).toBeLessThan(settings.sfxVolume);
  });

  it('returns a fresh default object on every call', () => {
    const first = createDefaultAudioSettings();

    first.musicVolume = 0.1;
    first.muted = true;

    expect(createDefaultAudioSettings()).toEqual({
      musicVolume: 0.6,
      sfxVolume: 0.8,
      muted: false,
    });
  });

  it('quantizes volume to the ten segments of the settings screen', () => {
    expect(normalizeVolume(0.34, 0.5)).toBeCloseTo(0.3, 6);
    expect(normalizeVolume(0.36, 0.5)).toBeCloseTo(0.4, 6);
    expect(normalizeVolume(0.96, 0.5)).toBe(1);
    expect(normalizeVolume(0.04, 0.5)).toBe(0);
  });

  it('clamps out-of-range and unusable volumes', () => {
    expect(normalizeVolume(-3, 0.5)).toBe(0);
    expect(normalizeVolume(42, 0.5)).toBe(1);
    expect(normalizeVolume(Number.NaN, 0.4)).toBe(0.4);
    expect(normalizeVolume(Number.POSITIVE_INFINITY, 0.3)).toBe(0.3);
    expect(normalizeVolume('0.7', 0.2)).toBe(0.2);
    expect(normalizeVolume(null, 0.9)).toBe(0.9);
  });

  it('moves one channel by one step and clamps at the ends', () => {
    const start = { musicVolume: 0.5, sfxVolume: 0.9, muted: false };

    expect(adjustVolume(start, 'music', 1).musicVolume).toBeCloseTo(0.6, 6);
    expect(adjustVolume(start, 'sfx', 1).sfxVolume).toBe(1);
    expect(adjustVolume(start, 'sfx', 1).musicVolume).toBe(0.5);
    expect(adjustVolume(start, 'music', -1).musicVolume).toBeCloseTo(0.4, 6);
    expect(adjustVolume({ ...start, musicVolume: 0 }, 'music', -1).musicVolume).toBe(0);
  });

  it('does not mutate the settings it adjusts', () => {
    const start = { musicVolume: 0.5, sfxVolume: 0.5, muted: false };
    const adjusted = adjustVolume(start, 'music', 1);

    expect(adjusted).not.toBe(start);
    expect(start.musicVolume).toBe(0.5);
  });

  it('toggles mute without losing the volumes', () => {
    const settings = { musicVolume: 0.3, sfxVolume: 0.4, muted: false };
    const muted = toggleMute(settings);

    expect(muted).toEqual({ musicVolume: 0.3, sfxVolume: 0.4, muted: true });
    expect(toggleMute(muted)).toEqual(settings);
  });

  it('reports zero effective volume while muted', () => {
    const settings = { musicVolume: 0.3, sfxVolume: 0.9, muted: false };

    expect(effectiveVolume(settings, 'music')).toBe(0.3);
    expect(effectiveVolume(settings, 'sfx')).toBe(0.9);
    expect(effectiveVolume(toggleMute(settings), 'music')).toBe(0);
    expect(effectiveVolume(toggleMute(settings), 'sfx')).toBe(0);
  });

  it('draws segments and percentages from the same quantized value', () => {
    expect(volumeSegments(0)).toBe(0);
    expect(volumeSegments(0.3)).toBe(3);
    expect(volumeSegments(0.96)).toBe(10);
    expect(formatVolume(0.5)).toBe('50%');
    expect(formatVolume(0.04)).toBe('0%');
    expect(formatVolume(2)).toBe('100%');
  });
});

describe('sanitizeAudioSettings', () => {
  it('accepts a well-formed object', () => {
    expect(sanitizeAudioSettings({ musicVolume: 0.3, sfxVolume: 1, muted: true })).toEqual({
      musicVolume: 0.3,
      sfxVolume: 1,
      muted: true,
    });
  });

  it('falls back to defaults for garbage', () => {
    const defaults = createDefaultAudioSettings();

    expect(sanitizeAudioSettings(null)).toEqual(defaults);
    expect(sanitizeAudioSettings('loud')).toEqual(defaults);
    expect(sanitizeAudioSettings([1])).toEqual(defaults);
    expect(sanitizeAudioSettings({ musicVolume: 'x', sfxVolume: null }).musicVolume).toBe(
      defaults.musicVolume,
    );
  });

  it('quantizes stored volumes to the grid', () => {
    expect(sanitizeAudioSettings({ musicVolume: 0.33, sfxVolume: 0.97 })).toEqual({
      musicVolume: 0.3,
      sfxVolume: 1,
      muted: false,
    });
  });

  it('treats only a literal true as muted', () => {
    expect(sanitizeAudioSettings({ muted: 'yes' }).muted).toBe(false);
    expect(sanitizeAudioSettings({ muted: 1 }).muted).toBe(false);
    expect(sanitizeAudioSettings({ muted: true }).muted).toBe(true);
  });

  it('ignores inherited values', () => {
    const inherited = Object.create({ musicVolume: 0.1, muted: true }) as Record<string, unknown>;

    expect(sanitizeAudioSettings(inherited)).toEqual(createDefaultAudioSettings());
  });
});
