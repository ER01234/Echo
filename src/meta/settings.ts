import type { SaveData } from '../data/save';
import type { AudioSettings } from '../data/settings';
import { sanitizeAudioSettings } from '../data/settings';
import type { SaveStorage } from './save';
import { writeSave } from './save';

/**
 * Persist the audio settings (task 5.1).
 *
 * The settings screen changes one value at a time, so this helper builds a new
 * save document from the old one, sanitizes the settings on the way in and
 * writes the result through the regular save layer. The write result is
 * reported instead of thrown: a private-mode browser must still let the player
 * change the volume for the current session.
 */
export interface AudioSettingsWrite {
  readonly save: SaveData;
  readonly written: boolean;
}

export function saveAudioSettings(
  storage: SaveStorage,
  save: SaveData,
  settings: AudioSettings,
): AudioSettingsWrite {
  const next = sanitizeAudioSettings(settings);
  const updated: SaveData = { ...save, settings: next };

  return { save: updated, written: writeSave(storage, updated) };
}
