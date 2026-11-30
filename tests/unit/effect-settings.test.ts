import { describe, expect, it } from 'vitest';
import {
  createDefaultEffectsSettings,
  effectsSettingsConfig,
  sanitizeEffectsSettings,
  toggleEffect,
} from '../../src/data/effect-settings';

describe('effect settings', () => {
  it('starts with both effects enabled', () => {
    expect(createDefaultEffectsSettings()).toEqual({
      screenShake: true,
      damageNumbers: true,
    });
    expect(effectsSettingsConfig.defaultScreenShake).toBe(true);
    expect(effectsSettingsConfig.defaultDamageNumbers).toBe(true);
  });

  it('returns a fresh object on every call', () => {
    const first = createDefaultEffectsSettings();

    first.screenShake = false;

    expect(createDefaultEffectsSettings().screenShake).toBe(true);
  });

  it('flips one switch without touching the other', () => {
    const start = createDefaultEffectsSettings();
    const noShake = toggleEffect(start, 'screenShake');

    expect(noShake).toEqual({ screenShake: false, damageNumbers: true });
    expect(start.screenShake).toBe(true);
    expect(toggleEffect(noShake, 'damageNumbers')).toEqual({
      screenShake: false,
      damageNumbers: false,
    });
  });
});

describe('sanitizeEffectsSettings', () => {
  it('accepts literal booleans', () => {
    expect(sanitizeEffectsSettings({ screenShake: false, damageNumbers: false })).toEqual({
      screenShake: false,
      damageNumbers: false,
    });
    expect(sanitizeEffectsSettings({ screenShake: true, damageNumbers: true })).toEqual({
      screenShake: true,
      damageNumbers: true,
    });
  });

  it('treats a missing or malformed value as enabled', () => {
    expect(sanitizeEffectsSettings(null)).toEqual(createDefaultEffectsSettings());
    expect(sanitizeEffectsSettings('off')).toEqual(createDefaultEffectsSettings());
    expect(sanitizeEffectsSettings({ screenShake: 'no', damageNumbers: 0 })).toEqual({
      screenShake: true,
      damageNumbers: true,
    });
  });

  it('only a literal false disables a switch', () => {
    expect(sanitizeEffectsSettings({ screenShake: false }).screenShake).toBe(false);
    expect(sanitizeEffectsSettings({ damageNumbers: false }).damageNumbers).toBe(false);
    expect(sanitizeEffectsSettings({ screenShake: 0 }).screenShake).toBe(true);
  });

  it('ignores inherited switches', () => {
    const inherited = Object.create({ screenShake: false }) as Record<string, unknown>;

    expect(sanitizeEffectsSettings(inherited).screenShake).toBe(true);
  });
});
