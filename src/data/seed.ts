import { simConfig } from './sim';

/**
 * Run seeds (task 4.7).
 *
 * docs/03-tech-architecture.md calls determinism a core property: a run seed
 * lets a bug be replayed and lets players share a "seed of the day". The daily
 * seed is derived from the UTC date, so every player gets the same number for
 * the same calendar day regardless of the local time zone.
 *
 * This module is pure data and math: the caller supplies the date. The hub
 * renders the result and the save stores only the chosen mode.
 */
export const seedModes = ['default', 'daily'] as const;

export type SeedMode = (typeof seedModes)[number];

export const seedConfig = {
  /** Fallback seed used by the "standard" mode and by older saves. */
  defaultSeed: simConfig.defaultRunSeed,
  /** Largest accepted seed: the simulation treats seeds as uint32. */
  maxSeed: 0xffff_ffff,
  /** Length of the `YYYY-MM-DD` key used by the daily seed. */
  dateKeyLength: 10,
} as const;

/** True when `value` is one of the saved seed modes. */
export function isSeedMode(value: unknown): value is SeedMode {
  return value === 'default' || value === 'daily';
}

/**
 * Turn anything into a usable uint32 seed.
 *
 * Broken values fall back to the standard seed; valid numbers are floored and
 * clamped, so a hand-edited save cannot make `Rng` throw.
 */
export function normalizeSeed(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return seedConfig.defaultSeed;
  }

  return Math.min(seedConfig.maxSeed, Math.max(0, Math.floor(value)));
}

/**
 * UTC calendar key, `YYYY-MM-DD`.
 *
 * UTC is deliberate: the daily seed is a shared challenge, so it must roll over
 * at the same instant for everyone. An invalid date falls back to the epoch
 * instead of producing `NaN-NaN-NaN`.
 */
export function utcDateKey(date: Date): string {
  if (!Number.isFinite(date.getTime())) {
    return '1970-01-01';
  }

  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * FNV-1a over the date key.
 *
 * A tiny non-cryptographic hash is enough here: the goal is a well-distributed
 * uint32 that is trivial to reproduce in tests and in the console.
 */
export function hashSeed(value: string): number {
  let hash = 0x811c_9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x0100_0193);
  }

  return hash >>> 0;
}

/** The seed for a UTC calendar day. */
export function dailySeed(date: Date): number {
  return hashSeed(utcDateKey(date));
}

/** The mode the `D` key switches to. */
export function nextSeedMode(mode: SeedMode): SeedMode {
  return mode === 'daily' ? 'default' : 'daily';
}
