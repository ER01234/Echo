import { biomeOrder } from '../data/biomes';
import type { BiomeId } from '../data/biomes';
import { roomConfig } from '../data/room';
import { stagingConfig } from '../data/staging';

/**
 * Shape of the current prototype run.
 *
 * docs/02 targets three biomes; the prototype ships two, and each biome is
 * three wave rooms plus a boss arena. Keeping the numbers here makes the Staging
 * Ground, the boss-victory branch and the reward depth explicit instead of
 * scattering `roomIndex === 3` through the scene code.
 *
 * `bossRoomIndex` is a room's index **inside its biome**; the global run index
 * is `biomeIndex * roomsPerBiome + bossRoomIndex`.
 */
export const runStructure = {
  /** Wave rooms before the boss. */
  waveRoomsPerBiome: roomConfig.bossRoomIndex,
  /** First room index inside a biome that is a boss arena. */
  bossRoomIndex: roomConfig.bossRoomIndex,
  /** All rooms of one biome, boss arena included. */
  roomsPerBiome: roomConfig.bossRoomIndex + 1,
  /** Biomes shipped in this prototype. */
  biomesPerRun: 3,
  /** Global room count of a full run. */
  totalRooms: (roomConfig.bossRoomIndex + 1) * 3,
} as const;

export type RunStructure = typeof runStructure;

function assertRoomIndex(roomIndex: number): void {
  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Room index must be a non-negative integer, got ${roomIndex}`);
  }
}

/**
 * Biome a global room index belongs to.
 *
 * The result is clamped to the last biome, so a caller that overshoots the run
 * gets the final biome instead of `undefined`.
 */
export function biomeIndexForRoom(roomIndex: number): number {
  assertRoomIndex(roomIndex);

  const index = Math.floor(roomIndex / runStructure.roomsPerBiome);

  return Math.min(runStructure.biomesPerRun - 1, index);
}

/** Room index inside its own biome (0..roomsPerBiome-1). */
export function roomIndexInBiome(roomIndex: number): number {
  assertRoomIndex(roomIndex);

  return roomIndex % runStructure.roomsPerBiome;
}

/** First global room index of a biome. */
export function firstRoomOfBiome(biomeIndex: number): number {
  if (!Number.isInteger(biomeIndex) || biomeIndex < 0) {
    throw new Error(`Biome index must be a non-negative integer, got ${biomeIndex}`);
  }

  return biomeIndex * runStructure.roomsPerBiome;
}

/** Biome id of a global room index. */
export function biomeIdForRoom(roomIndex: number): BiomeId {
  return biomeOrder[biomeIndexForRoom(roomIndex)];
}

/** True for the boss arena of the current biome. */
export function isBossRoom(roomIndex: number): boolean {
  return roomIndexInBiome(roomIndex) >= runStructure.bossRoomIndex;
}

/** True once the room index reaches the biome's boss arena. */
export function isBiomeComplete(roomIndex: number): boolean {
  return isBossRoom(roomIndex);
}

/** True when the current biome is the last one in the prototype run. */
export function isRunComplete(biomeIndex: number): boolean {
  return biomeIndex + 1 >= runStructure.biomesPerRun;
}

/** Clamp a carried boss counter into the valid range for the run. */
export function clampBossesDefeated(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(runStructure.biomesPerRun, Math.max(0, Math.floor(value)));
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
