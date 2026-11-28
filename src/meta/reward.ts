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
  /** Index of the room the run ended in; the run's last room is the boss. */
  readonly roomIndex: number;
  /**
   * Bosses defeated during the run (0..biomesPerRun). Omitted means "one on
   * victory, none on death", which keeps older callers behaving as before.
   */
  readonly bossesDefeated?: number;
  /**
   * Permanent shard bonus from the meta tree (task 3.7). `1` or a broken value
   * means no bonus; the extra shards are reported as `metaBonus`.
   */
  readonly shardMultiplier?: number;
  /** Shards already in the wallet before this payout (task 3.9). */
  readonly walletShards?: number;
  /** True while the player owns no tree node yet (task 3.9). */
  readonly guaranteeFirstNode?: boolean;
  /** Price the guarantee tops the wallet up to; zero disables it. */
  readonly firstNodeCost?: number;
}

export interface RunRewards {
  /** Shards picked up during the run. */
  readonly collected: number;
  /** Shards for every room the run cleared, including bosses. */
  readonly depthBonus: number;
  /** Shards for every boss defeated; zero for a bossless run. */
  readonly bossBonus: number;
  /** Extra shards granted by the meta tree; already part of `total`. */
  readonly metaBonus: number;
  /** Top-up that makes the first tree node affordable; already in `total`. */
  readonly firstNodeBonus: number;
  readonly total: number;
}

/** Every room of a full run: two biomes of three waves plus a boss each. */
const MAX_CLEARED_ROOMS = runStructure.totalRooms;

function clampInteger(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.floor(value)));
}

/**
 * Split the payout into its parts.
 *
 * Hostile input cannot inflate the reward: the shard count, the room index, the
 * boss count and the total are all clamped, and a non-numeric value earns
 * nothing. A won run counts its boss room as cleared, so victory always pays
 * more than dying on the same depth. The boss bonus is paid per boss, so a run
 * that fell in the second biome still gets credit for the first one.
 */
export function computeRunRewards(input: RunRewardInput): RunRewards {
  const collected = clampInteger(input.shardsCollected, 0, saveLimits.maxCurrency);
  const roomIndex = clampInteger(input.roomIndex, 0, MAX_CLEARED_ROOMS);
  const clearedRooms = Math.min(
    MAX_CLEARED_ROOMS,
    input.outcome === 'victory' ? roomIndex + 1 : roomIndex,
  );
  const depthBonus = clearedRooms * runEndConfig.shardsPerRoom;
  const bossesDefeated =
    input.bossesDefeated === undefined
      ? input.outcome === 'victory'
        ? 1
        : 0
      : clampInteger(input.bossesDefeated, 0, runStructure.biomesPerRun);
  const bossBonus = bossesDefeated * runEndConfig.bossBonus;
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
  const subtotal = clampInteger(base + metaBonus, 0, saveLimits.maxCurrency);
  // Task 3.9: a player who owns no node yet must be able to buy one after the
  // first run. The top-up looks at the wallet after this payout, so running
  // without buying cannot farm shards: a wallet already at the price gets zero.
  const wallet = clampInteger(input.walletShards, 0, saveLimits.maxCurrency);
  const firstNodeCost = clampInteger(input.firstNodeCost, 0, saveLimits.maxCurrency);
  const firstNodeBonus =
    input.guaranteeFirstNode === true
      ? clampInteger(
          firstNodeCost - Math.min(saveLimits.maxCurrency, wallet + subtotal),
          0,
          saveLimits.maxCurrency,
        )
      : 0;
  const total = clampInteger(subtotal + firstNodeBonus, 0, saveLimits.maxCurrency);

  return { collected, depthBonus, bossBonus, metaBonus, firstNodeBonus, total };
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
