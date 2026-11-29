import type { SaveData, SaveHubState } from '../data/save';
import { dailySeed, isSeedMode, nextSeedMode, seedConfig, utcDateKey } from '../data/seed';
import type { SeedMode } from '../data/seed';
import { sanitizeSave } from './save';

/**
 * Seed selection in the hub (task 4.7).
 *
 * The save stores the mode only: `daily` is resolved from the UTC date at the
 * moment the hub opens or the run starts, so the number follows the calendar
 * instead of freezing at the day it was first enabled. Everything is pure; the
 * caller passes the current date.
 */
export interface ResolvedRunSeed {
  readonly seed: number;
  readonly mode: SeedMode;
  /** UTC day that produced a daily seed; null in standard mode. */
  readonly dateKey: string | null;
}

/** Resolve the seed a run should use for a hub selection and a date. */
export function resolveRunSeed(
  hub: Pick<SaveHubState, 'seedMode'> | null | undefined,
  date: Date,
): ResolvedRunSeed {
  const mode: SeedMode = hub?.seedMode === 'daily' ? 'daily' : 'default';

  if (mode === 'daily') {
    return { seed: dailySeed(date), mode, dateKey: utcDateKey(date) };
  }

  return { seed: seedConfig.defaultSeed, mode, dateKey: null };
}

/**
 * Save a new seed mode.
 *
 * The result is sanitized, because the hub may write it straight to storage.
 * The input is never mutated; `seedMode` stays the only new field.
 */
export function rememberSeedMode(save: SaveData, mode: SeedMode): SaveData {
  const clean = sanitizeSave(save);

  return {
    ...clean,
    hub: { ...clean.hub, seedMode: isSeedMode(mode) ? mode : 'default' },
  };
}

/** Toggle between the standard seed and the seed of the day. */
export function toggleSeedMode(save: SaveData): SaveData {
  return rememberSeedMode(save, nextSeedMode(save.hub?.seedMode === 'daily' ? 'daily' : 'default'));
}
