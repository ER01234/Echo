/**
 * Audio settings of the game (task 5.1).
 *
 * docs/02 section 12 lists volume controls in the menu, and the roadmap asks
 * for a working mute that survives a reload. The values live in the save
 * document (schema v7) as fractions from 0 to 1 with a fixed step, so the same
 * numbers drive the Web Audio gains and the on-screen segments.
 *
 * This module is pure: no DOM, no clock, no Phaser, so the sanitizer and the
 * step helpers are unit-testable in Node.
 */

export const audioSettingsConfig = {
  minVolume: 0,
  maxVolume: 1,
  /** Volume is adjusted in tenths: ten segments fit the settings screen. */
  step: 0.1,
  segments: 10,
  defaultMusicVolume: 0.6,
  defaultSfxVolume: 0.8,
} as const;

export type AudioChannel = 'music' | 'sfx';

/** Persisted sound preferences. */
export interface AudioSettings {
  musicVolume: number;
  sfxVolume: number;
  /** One switch silences both channels; the volumes are kept. */
  muted: boolean;
}

export function createDefaultAudioSettings(): AudioSettings {
  return {
    musicVolume: audioSettingsConfig.defaultMusicVolume,
    sfxVolume: audioSettingsConfig.defaultSfxVolume,
    muted: false,
  };
}

/** Round to the nearest step and clamp into the allowed range. */
export function normalizeVolume(value: unknown, fallback: number): number {
  const safeFallback = clampVolume(fallback);

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return safeFallback;
  }

  return clampVolume(Math.round(value / audioSettingsConfig.step) * audioSettingsConfig.step);
}

function clampVolume(value: number): number {
  const { minVolume, maxVolume } = audioSettingsConfig;

  return Math.min(maxVolume, Math.max(minVolume, Math.round(value * 1000) / 1000));
}

/**
 * Rebuild settings from anything that was stored on disk.
 *
 * Volumes are quantized to the step, so a hand-edited save cannot put the UI
 * between two segments; an unknown mute flag falls back to "sound is on".
 */
export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const defaults = createDefaultAudioSettings();
  const source = isPlainObject(raw) ? raw : {};

  return {
    musicVolume: normalizeVolume(
      Object.hasOwn(source, 'musicVolume') ? source.musicVolume : undefined,
      defaults.musicVolume,
    ),
    sfxVolume: normalizeVolume(
      Object.hasOwn(source, 'sfxVolume') ? source.sfxVolume : undefined,
      defaults.sfxVolume,
    ),
    muted: Object.hasOwn(source, 'muted') && source.muted === true,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The volume of one channel after mute is taken into account. */
export function effectiveVolume(settings: AudioSettings, channel: AudioChannel): number {
  if (settings.muted) {
    return 0;
  }

  return channel === 'music' ? settings.musicVolume : settings.sfxVolume;
}

/**
 * Move one channel by one step.
 *
 * Returns a new object: the save layer and the settings screen both rely on
 * values being replaced rather than mutated in place.
 */
export function adjustVolume(
  settings: AudioSettings,
  channel: AudioChannel,
  direction: -1 | 1,
): AudioSettings {
  const key = channel === 'music' ? 'musicVolume' : 'sfxVolume';
  const current = settings[key];
  const next = normalizeVolume(current + direction * audioSettingsConfig.step, current);

  return { ...settings, [key]: next };
}

/** Flip the mute switch; volumes stay untouched. */
export function toggleMute(settings: AudioSettings): AudioSettings {
  return { ...settings, muted: !settings.muted };
}

/** Number of filled segments for a volume, 0..10. */
export function volumeSegments(volume: number): number {
  return Math.round(normalizeVolume(volume, 0) * audioSettingsConfig.segments);
}

/** "60%" for the settings screen. */
export function formatVolume(volume: number): string {
  return `${Math.round(normalizeVolume(volume, 0) * 100)}%`;
}
