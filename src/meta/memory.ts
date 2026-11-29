import { memoryRankConfig } from '../data/memory';
import { saveLimits } from '../data/save';
import type { SaveData } from '../data/save';
import { sanitizeSave } from './save';

/**
 * Repeatable Memory purchase (task 4.6).
 *
 * Each rank adds a flat amount of Echo power for the rest of the account. The
 * rules are pure and return a fresh save; the archive scene only renders the
 * result and writes it.
 */
export type MemoryRankFailure = 'max-rank' | 'not-enough-memory';

export interface MemoryRankPurchase {
  readonly save: SaveData;
  readonly bought: boolean;
  readonly reason: MemoryRankFailure | 'bought';
  /** Rank after the attempt. */
  readonly rank: number;
  readonly spent: number;
}

/** Ranks already bought, clamped to the configured ceiling. */
export function memoryRank(save: SaveData): number {
  const value = save.progress?.memoryRanks;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(memoryRankConfig.maxRanks, Math.max(0, Math.floor(value)));
}

/** Additive Echo power from the bought ranks. */
export function memoryEchoPower(rank: number): number {
  if (!Number.isFinite(rank)) {
    return 0;
  }

  const safeRank = Math.min(memoryRankConfig.maxRanks, Math.max(0, Math.floor(rank)));

  return safeRank * memoryRankConfig.powerPerRank;
}

/** Memory price of the next rank. */
export function memoryRankPrice(): number {
  return memoryRankConfig.costPerRank;
}

/**
 * Buy one rank.
 *
 * Refuses a maxed account and an empty wallet without changing anything. The
 * returned document is always sanitized, even on failure, so callers can write
 * it without branching.
 */
export function buyMemoryRank(save: SaveData): MemoryRankPurchase {
  const clean = sanitizeSave(save);
  const rank = memoryRank(clean);

  if (rank >= memoryRankConfig.maxRanks) {
    return { save: clean, bought: false, reason: 'max-rank', rank, spent: 0 };
  }

  const cost = memoryRankConfig.costPerRank;

  if (clean.meta.memory < cost) {
    return { save: clean, bought: false, reason: 'not-enough-memory', rank, spent: 0 };
  }

  return {
    save: {
      ...clean,
      meta: {
        ...clean.meta,
        memory: Math.min(saveLimits.maxCurrency, clean.meta.memory - cost),
      },
      progress: { ...clean.progress, memoryRanks: rank + 1 },
    },
    bought: true,
    reason: 'bought',
    rank: rank + 1,
    spent: cost,
  };
}
