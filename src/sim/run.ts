import { roomConfig } from '../data/room';
import { stagingConfig } from '../data/staging';

/**
 * Shape of the current prototype run.
 *
 * docs/02 targets three biomes, but only biome 1 has content. Keeping the
 * count here makes the Staging Ground and run-complete checks explicit instead
 * of scattering `roomIndex === 3` through the scene code.
 */
export const runStructure = {
  /** Wave rooms before the boss. */
  waveRoomsPerBiome: roomConfig.bossRoomIndex,
  /** First index that is a boss arena. */
  bossRoomIndex: roomConfig.bossRoomIndex,
  /** Biomes shipped in this prototype. */
  biomesPerRun: 1,
} as const;

export type RunStructure = typeof runStructure;

/** True for the boss arena and anything beyond it (there is nothing beyond). */
export function isBossRoom(roomIndex: number): boolean {
  return roomIndex >= runStructure.bossRoomIndex;
}

/** True once the room index reaches the biome's boss arena. */
export function isBiomeComplete(roomIndex: number): boolean {
  return roomIndex >= runStructure.bossRoomIndex;
}

/** True when the current biome is the last one in the prototype run. */
export function isRunComplete(biomeIndex: number): boolean {
  return biomeIndex + 1 >= runStructure.biomesPerRun;
}

/** Safe-room state carried between combat scenes. */
export interface StagingState {
  readonly hp: number;
  readonly maxHp: number;
  readonly shards: number;
  /** The paid rest can be used only once per visit. */
  readonly rested: boolean;
}

/** Clamp values handed over by the combat scene into a valid safe-room state. */
export function createStagingState(hp: number, maxHp: number, shards: number): StagingState {
  const safeMaxHp = Number.isFinite(maxHp) ? Math.max(1, maxHp) : 1;
  const safeHp = Number.isFinite(hp) ? Math.min(safeMaxHp, Math.max(0, hp)) : 0;
  const safeShards = Number.isFinite(shards) ? Math.max(0, Math.floor(shards)) : 0;

  return { hp: safeHp, maxHp: safeMaxHp, shards: safeShards, rested: false };
}

/** HP restored by one rest, rounded up. */
export function stagingHealAmount(maxHp: number): number {
  return Math.max(stagingConfig.minHeal, Math.ceil(maxHp * stagingConfig.healFraction));
}

/** The rest is available while hurt, unspent and affordable. */
export function canRest(state: StagingState): boolean {
  return !state.rested && state.hp < state.maxHp && state.shards >= stagingConfig.healCost;
}

/**
 * Spend shards for one heal. Returns the same object when the rest is not
 * available, so callers can compare identity to detect a no-op.
 */
export function restAtStaging(state: StagingState): StagingState {
  if (!canRest(state)) {
    return state;
  }

  return {
    hp: Math.min(state.maxHp, state.hp + stagingHealAmount(state.maxHp)),
    maxHp: state.maxHp,
    shards: state.shards - stagingConfig.healCost,
    rested: true,
  };
}
