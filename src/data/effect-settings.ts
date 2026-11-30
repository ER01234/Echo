/**
 * Visual effects preferences (task 5.2).
 *
 * The roadmap asks for screen shake "with a way to turn it off", and damage
 * numbers are the other new always-on overlay. Both live in the save document
 * (schema v8) next to the audio settings, so a player who dislikes motion or
 * floating numbers keeps that choice after a reload.
 *
 * Pure module: no DOM, clock or Phaser, so the sanitizer is unit-testable.
 */

export const effectsSettingsConfig = {
  defaultScreenShake: true,
  defaultDamageNumbers: true,
} as const;

export interface EffectsSettings {
  /** Camera shake on hits, deaths and boss phase changes. */
  screenShake: boolean;
  /** Floating damage numbers over enemies. */
  damageNumbers: boolean;
}

export function createDefaultEffectsSettings(): EffectsSettings {
  return {
    screenShake: effectsSettingsConfig.defaultScreenShake,
    damageNumbers: effectsSettingsConfig.defaultDamageNumbers,
  };
}

/**
 * Rebuild the effect switches from stored data.
 *
 * Only a literal `false` turns a switch off; a missing or malformed field means
 * "on". That way an old v7 save (which has no `effects` block) and a hand-edited
 * value both keep the intended default instead of silently disabling effects.
 */
export function sanitizeEffectsSettings(raw: unknown): EffectsSettings {
  const source = isPlainObject(raw) ? raw : {};

  return {
    screenShake: readSwitch(source, 'screenShake'),
    damageNumbers: readSwitch(source, 'damageNumbers'),
  };
}

function readSwitch(source: Readonly<Record<string, unknown>>, key: string): boolean {
  if (!Object.hasOwn(source, key)) {
    return true;
  }

  return source[key] !== false;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Flip one switch; returns a new object like the audio settings helpers. */
export function toggleEffect(
  settings: EffectsSettings,
  key: keyof EffectsSettings,
): EffectsSettings {
  return { ...settings, [key]: !settings[key] };
}
