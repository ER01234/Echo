import type { EnemyId } from '../data/enemies';
import { roomConfig } from '../data/room';
import { spawnEnemyRing } from './enemy';
import { Rng } from './rng';
import type { World } from './world';

/** One scheduled wave: `count` enemies of `kind` at `at` seconds. */
export interface WaveSpawn {
  readonly at: number;
  readonly count: number;
  readonly kind: EnemyId;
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
  readonly plan: WavePlan;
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

/**
 * Build the wave table for one room.
 *
 * Times and counts get a small seeded jitter, so the same run seed always
 * produces the same room and different seeds feel different. The plan is pure:
 * it does not touch the world or its RNG.
 */
export function generateWave(roomIndex: number, seed: number): WavePlan {
  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Room index must be a non-negative integer, got ${roomIndex}`);
  }

  if (!Number.isFinite(seed)) {
    throw new Error(`Room seed must be finite, got ${seed}`);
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

    spawns.push({ at, count: Math.max(0, jitteredCount), kind: 'crawler' });
  }

  return {
    durationSeconds: roomConfig.durationSeconds,
    maxAlive: roomConfig.maxAlive,
    spawns,
  };
}

/** Attach a freshly generated room to the world. */
export function createRoom(world: World, roomIndex = 0): RoomState {
  if (world.room !== null) {
    throw new Error('World already has a room');
  }

  const room: RoomState = {
    roomIndex,
    plan: generateWave(roomIndex, world.seed),
    elapsed: 0,
    nextSpawn: 0,
    status: 'active',
  };

  world.room = room;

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

  while (room.nextSpawn < room.plan.spawns.length) {
    const wave = room.plan.spawns[room.nextSpawn];

    if (wave.at > room.elapsed) {
      break;
    }

    room.nextSpawn += 1;

    const freeSlots = room.plan.maxAlive - world.enemies.length;

    if (freeSlots <= 0) {
      continue;
    }

    spawnEnemyRing(world, wave.kind, Math.min(wave.count, freeSlots));
  }

  if (room.elapsed >= room.plan.durationSeconds - 1e-6) {
    room.elapsed = room.plan.durationSeconds;
    room.status = 'won';
  }
}
