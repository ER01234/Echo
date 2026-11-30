import type { EffectsSettings } from '../data/effect-settings';
import { sanitizeEffectsSettings } from '../data/effect-settings';
import type { SaveData } from '../data/save';
import type { AudioSettings } from '../data/settings';
import { sanitizeAudioSettings } from '../data/settings';
import type { SaveStorage } from './save';
import { writeSave } from './save';

/**
 * Persist the settings screen values (tasks 5.1 and 5.2).
 *
 * The screen changes one value at a time, so this helper builds a new save
 * document from the old one, sanitizes both blocks on the way in and writes the
 * result through the regular save layer. The write result is reported instead
 * of thrown: a private-mode browser must still let the player change settings
 * for the current session.
 */
export interface SettingsWrite {
  readonly save: SaveData;
  readonly written: boolean;
}

export function saveSettings(
  storage: SaveStorage,
  save: SaveData,
  audio: AudioSettings,
  effects: EffectsSettings,
): SettingsWrite {
  const updated: SaveData = {
    ...save,
    settings: sanitizeAudioSettings(audio),
    effects: sanitizeEffectsSettings(effects),
  };

  return { save: updated, written: writeSave(storage, updated) };
}

/** Audio-only write kept for callers that do not touch the effect switches. */
export function saveAudioSettings(
  storage: SaveStorage,
  save: SaveData,
  settings: AudioSettings,
): SettingsWrite {
  return saveSettings(storage, save, settings, save.effects);
}
