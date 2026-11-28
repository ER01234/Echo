import type { BiomeId } from '../data/biomes';
import { biomeDefinitions } from '../data/biomes';
import type { EnemyId } from '../data/enemies';
import { biomeWaveRecipes, roomConfig } from '../data/room';
import { spawnBoss } from './boss';
import { spawnEnemyRing } from './enemy';
import { Rng } from './rng';
import { biomeIdForRoom, isBossRoom } from './run';
import type { World } from './world';

export type RoomKind = 'wave' | 'boss';

/** One group of enemies inside a wave. */
export interface EnemyGroup {
  readonly kind: EnemyId;
  readonly count: number;
}

/** One scheduled wave: its groups spawn together at `at` seconds. */
export interface WaveSpawn {
  readonly at: number;
  readonly groups: readonly EnemyGroup[];
}

/** Deterministic room layout generated from a seed. */
export interface WavePlan {
  readonly durationSeconds: number;
  readonly maxAlive: number;
  readonly spawns: readonly WaveSpawn[];
}

export type RoomStatus = 'active' | 'won' | 'lost';

export interface RoomState {
  readonly roomIndex: number;
  readonly kind: RoomKind;
  /** Biome that owns this room; drives the wave table and the arena floor. */
  readonly biomeId: BiomeId;
  readonly plan: WavePlan;
  /** Boss reference for a boss room; null in wave rooms. */
  readonly bossId: EnemyId | null;
  /** Seconds the room has been running. */
  elapsed: number;
  /** Index of the next wave to spawn. */
  nextSpawn: number;
  status: RoomStatus;
}

/** Keeps room plans independent of each other while staying seed-derived. */
const ROOM_SEED_STRIDE = 7919;
const ROOM_SEED_SALT = 0x9e3779b9;
const UINT32 = 0x100000000;

/** Total number of enemies in a wave, including the elite. */
export function waveCount(wave: WaveSpawn): number {
  return wave.groups.reduce((total, group) => total + group.count, 0);
}

/**
 * Split a wave size between the recipe's enemy kinds.
 *
 * Shares are normalised and floored; the remainder goes to the last entry, so
 * the split is deterministic and never loses or invents an enemy. Kinds that
 * round down to zero are omitted, which keeps early waves readable.
 */
function distributeGroups(count: number, waveIndex: number, biomeId: BiomeId): EnemyGroup[] {
  const recipes = biomeWaveRecipes[biomeId];
  const biome = biomeDefinitions[biomeId];
  const recipe = recipes[Math.min(waveIndex, recipes.length - 1)];
  const totalShare = recipe.reduce((total, entry) => total + entry.share, 0);
  const groups: EnemyGroup[] = [];
  let remaining = count;

  recipe.forEach((entry, index) => {
    const share = totalShare > 0 ? entry.share / totalShare : 0;
    const groupCount = index === recipe.length - 1 ? remaining : Math.floor(count * share);

    if (groupCount > 0) {
      groups.push({ kind: entry.kind, count: groupCount });
      remaining -= groupCount;
    }
  });

  if (groups.length === 0) {
    groups.push({ kind: 'crawler', count });
  }

  if (waveIndex === roomConfig.eliteWaveIndex) {
    for (const eliteId of biome.eliteIds) {
      groups.push({ kind: eliteId, count: 1 });
    }
  }

  return groups;
}

/**
 * Build the wave table for one room.
 *
 * Times and counts get a small seeded jitter, so the same run seed always
 * produces the same room and different seeds feel different. The plan is pure:
 * it does not touch the world or its RNG.
 */
export function generateWave(
  roomIndex: number,
  seed: number,
  biomeId: BiomeId = biomeIdForRoom(roomIndex),
): WavePlan {
  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Room index must be a non-negative integer, got ${roomIndex}`);
  }

  if (!Number.isFinite(seed)) {
    throw new Error(`Room seed must be finite, got ${seed}`);
  }

  const biome = biomeDefinitions[biomeId];

  if (biome === undefined) {
    throw new Error(`Unknown biome "${biomeId}"`);
  }

  const rng = new Rng((seed + roomIndex * ROOM_SEED_STRIDE + ROOM_SEED_SALT) % UINT32);
  const waves =
    Math.floor((roomConfig.durationSeconds - roomConfig.firstSpawnAt) / roomConfig.spawnInterval) +
    1;
  const spawns: WaveSpawn[] = [];

  for (let index = 0; index < waves; index += 1) {
    const jitteredTime =
      roomConfig.firstSpawnAt +
      index * roomConfig.spawnInterval +
      rng.range(-roomConfig.timeJitter, roomConfig.timeJitter);
    const at = Math.min(roomConfig.durationSeconds - 0.01, Math.max(0, jitteredTime));
    const jitteredCount =
      roomConfig.initialCount +
      index * roomConfig.countGrowth +
      rng.int(0, roomConfig.countJitter + 1);

    spawns.push({
      at,
      groups: distributeGroups(Math.max(0, jitteredCount), index, biomeId),
    });
  }

  return {
    durationSeconds: roomConfig.durationSeconds,
    maxAlive: roomConfig.maxAlive,
    spawns,
  };
}

/** A boss room has no waves and no countdown; the boss itself ends the fight. */
function generateBossPlan(): WavePlan {
  return {
    durationSeconds: 0,
    maxAlive: roomConfig.maxAlive,
    spawns: [],
  };
}

/**
 * Attach a freshly generated room to the world.
 *
 * The biome is derived from the global room index through `biomeOrder`, so a
 * run switches from the ruins to the mires exactly at room 4. Tests and the
 * `?biome` dev shortcut may override it, which keeps single-biome checks cheap.
 */
export function createRoom(
  world: World,
  roomIndex = 0,
  biomeId: BiomeId = biomeIdForRoom(roomIndex),
): RoomState {
  if (world.room !== null) {
    throw new Error('World already has a room');
  }

  const biome = biomeDefinitions[biomeId];

  if (biome === undefined) {
    throw new Error(`Unknown biome "${biomeId}"`);
  }

  const kind: RoomKind = isBossRoom(roomIndex) ? 'boss' : 'wave';
  const bossId = kind === 'boss' ? biome.bossId : null;
  const room: RoomState = {
    roomIndex,
    kind,
    biomeId,
    plan: kind === 'boss' ? generateBossPlan() : generateWave(roomIndex, world.seed, biomeId),
    bossId,
    elapsed: 0,
    nextSpawn: 0,
    status: 'active',
  };

  world.room = room;

  if (kind === 'boss') {
    if (bossId === null) {
      throw new Error(`Biome "${biomeId}" has no boss to spawn`);
    }

    const boss = spawnBoss(world, bossId);

    if (boss === null) {
      throw new Error('Could not spawn the boss: entity pool is exhausted');
    }
  }

  return room;
}

/**
 * Advance the room clock, spawn due waves, and settle the win/lose state.
 *
 * A room is won when its timer runs out with the player alive, and lost when
 * the player dies first. Waves are spawned on the arena ring and are capped by
 * `maxAlive`; a wave that does not fit is skipped rather than queued.
 */
export function updateRoom(world: World): void {
  const room = world.room;

  if (room === null || room.status !== 'active') {
    return;
  }

  if (world.player !== null && !world.player.alive) {
    room.status = 'lost';
    return;
  }

  room.elapsed += world.fixedStep;

  if (room.kind === 'boss') {
    if (world.boss === null || !world.boss.enemy.entity.active) {
      room.status = 'won';
    }

    return;
  }

  while (room.nextSpawn < room.plan.spawns.length) {
    const wave = room.plan.spawns[room.nextSpawn];

    if (wave.at > room.elapsed) {
      break;
    }

    room.nextSpawn += 1;

    for (const group of wave.groups) {
      const freeSlots = room.plan.maxAlive - world.enemies.length;

      if (freeSlots <= 0) {
        break;
      }

      spawnEnemyRing(world, group.kind, Math.min(group.count, freeSlots));
    }
  }

  if (room.elapsed >= room.plan.durationSeconds - 1e-6) {
    room.elapsed = room.plan.durationSeconds;
    room.status = 'won';
  }
}
