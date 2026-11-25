import { saveLimits } from '../data/save';
import type { SaveData } from '../data/save';
import { runEndConfig } from '../data/run-end';
import type { RunOutcome } from '../data/run-end';
import { runStructure } from '../sim/run';
import { sanitizeSave } from './save';

/**
 * Meta rewards for a finished run (task 3.2).
 *
 * docs/02 section 8 earns shards for kills, depth and bosses, so the payout is
 * the shards collected during the run plus a bonus per cleared room and a bonus
 * for the boss. Only `meta/save.ts` decides where the result is stored.
 */

export interface RunRewardInput {
  readonly outcome: RunOutcome;
  readonly shardsCollected: number;
  /** Index of the room the run ended in; the boss arena is the last index. */
  readonly roomIndex: number;
  /**
   * Permanent shard bonus from the meta tree (task 3.7). `1` or a broken value
   * means no bonus; the extra shards are reported as `metaBonus`.
   */
  readonly shardMultiplier?: number;
}

export interface RunRewards {
  /** Shards picked up during the run. */
  readonly collected: number;
  /** Shards for every room the run cleared, including the boss on victory. */
  readonly depthBonus: number;
  /** Shards for the boss; zero unless the run was won. */
  readonly bossBonus: number;
  /** Extra shards granted by the meta tree; already part of `total`. */
  readonly metaBonus: number;
  readonly total: number;
}

/** Wave rooms plus the boss arena: the deepest a run can get. */
const MAX_CLEARED_ROOMS = runStructure.bossRoomIndex + 1;

function clampInteger(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.floor(value)));
}

/**
 * Split the payout into its parts.
 *
 * Hostile input cannot inflate the reward: the shard count, the room index and
 * the total are all clamped, and a non-numeric value earns nothing. A won run
 * counts its boss room as cleared, so victory always pays more than dying on
 * the same depth.
 */
export function computeRunRewards(input: RunRewardInput): RunRewards {
  const collected = clampInteger(input.shardsCollected, 0, saveLimits.maxCurrency);
  const roomIndex = clampInteger(input.roomIndex, 0, MAX_CLEARED_ROOMS);
  const clearedRooms = Math.min(
    MAX_CLEARED_ROOMS,
    input.outcome === 'victory' ? roomIndex + 1 : roomIndex,
  );
  const depthBonus = clearedRooms * runEndConfig.shardsPerRoom;
  const bossBonus = input.outcome === 'victory' ? runEndConfig.bossBonus : 0;
  const base = collected + depthBonus + bossBonus;
  const multiplier =
    typeof input.shardMultiplier === 'number' && Number.isFinite(input.shardMultiplier)
      ? Math.max(1, input.shardMultiplier)
      : 1;
  // The epsilon keeps 20 * 15% from flooring to 2 because 1.15 - 1 is slightly
  // below 0.15 in binary floating point.
  const metaBonus = clampInteger(
    Math.floor(base * (multiplier - 1) + 1e-9),
    0,
    saveLimits.maxCurrency,
  );
  const total = clampInteger(base + metaBonus, 0, saveLimits.maxCurrency);

  return { collected, depthBonus, bossBonus, metaBonus, total };
}

/**
 * Add the payout to the meta currency and return a fresh save object.
 *
 * The input is sanitized first and never mutated: callers can grant the same
 * rewards twice by accident without corrupting the old data, and a hostile or
 * broken save cannot overflow the currency.
 */
export function grantRunRewards(save: SaveData, rewards: RunRewards): SaveData {
  const clean = sanitizeSave(save);
  const bonus = clampInteger(rewards.total, 0, saveLimits.maxCurrency);
  const shards = clampInteger(clean.meta.shards + bonus, 0, saveLimits.maxCurrency);

  return {
    ...clean,
    meta: {
      ...clean.meta,
      shards,
    },
  };
}
