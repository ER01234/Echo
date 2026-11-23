import { describe, expect, it } from 'vitest';
import { shardDrop } from '../../src/data/loot';
import { playerStats } from '../../src/data/player';
import { roomConfig } from '../../src/data/room';
import { spawnShard } from '../../src/sim/pickup';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { StatBlock } from '../../src/sim/stat-block';
import { World } from '../../src/sim/world';

function makeWorld(): World {
  return new World({ seed: 11 });
}

function makePlayer(world: World, stats?: StatBlock) {
  const player = createPlayer(world, stats === undefined ? {} : { stats });

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

describe('shard magnet', () => {
  it('leaves shards outside the pickup radius alone', () => {
    const world = makeWorld();
    makePlayer(world);
    const shard = spawnShard(world, 1000, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    const startX = shard.entity.x;

    world.step();

    expect(shard.entity.vx).toBe(0);
    expect(shard.entity.vy).toBe(0);
    expect(shard.entity.x).toBe(startX);
    expect(world.shards).toHaveLength(1);
    expect(world.shardsCollected).toBe(0);
  });

  it('pulls shards inside the pickup radius toward the player', () => {
    const world = makeWorld();
    makePlayer(world);
    const shard = spawnShard(world, 850, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    world.step();

    expect(shard.entity.vx).toBeCloseTo(-shardDrop.pullSpeed, 10);
    expect(shard.entity.vy).toBe(0);
    expect(shard.entity.x).toBeCloseTo(850 - shardDrop.pullSpeed / 60, 6);
    expect(world.shardsCollected).toBe(0);
  });

  it('uses the pickupRadius stat as the magnet range', () => {
    const world = makeWorld();
    makePlayer(world, new StatBlock({ ...playerStats, pickupRadius: 200 }));
    const shard = spawnShard(world, 950, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    world.step();

    expect(shard.entity.vx).toBeCloseTo(-shardDrop.pullSpeed, 10);
  });

  it('does not pull with a zero pickup radius', () => {
    const world = makeWorld();
    makePlayer(world, new StatBlock({ ...playerStats, pickupRadius: 0 }));
    const shard = spawnShard(world, 850, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    world.step();

    expect(shard.entity.vx).toBe(0);
    expect(shard.entity.x).toBe(850);
  });

  it('collects a shard on contact and counts its value', () => {
    const world = makeWorld();
    makePlayer(world);
    const shard = spawnShard(world, 820, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    world.step();

    expect(world.shardsCollected).toBe(shardDrop.value);
    expect(world.shards).toHaveLength(0);
    expect(shard.entity.active).toBe(false);
    expect(world.activeCount).toBe(1);
  });

  it('counts custom shard values', () => {
    const world = makeWorld();
    makePlayer(world);
    spawnShard(world, 810, 600, 5);

    world.step();

    expect(world.shardsCollected).toBe(5);
  });

  it('collects several shards in one step', () => {
    const world = makeWorld();
    makePlayer(world);
    spawnShard(world, 815, 600);
    spawnShard(world, 800, 618);

    world.step();

    expect(world.shardsCollected).toBe(2);
    expect(world.shards).toHaveLength(0);
  });

  it('does not collect or pull after the player dies', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const shard = spawnShard(world, 830, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    damagePlayer(player, 1000);
    world.step();

    expect(world.shardsCollected).toBe(0);
    expect(world.shards).toHaveLength(1);
    expect(shard.entity.vx).toBe(0);
    expect(shard.entity.vy).toBe(0);
  });

  it('keeps shards inert without a player', () => {
    const world = makeWorld();
    spawnShard(world, 800, 630);

    world.step();

    expect(world.shards).toHaveLength(1);
    expect(world.shardsCollected).toBe(0);
  });
});

describe('room timer', () => {
  it('starts at the configured duration', () => {
    const world = makeWorld();

    expect(roomConfig.durationSeconds).toBe(45);
    expect(world.roomTimeLeft).toBe(45);
  });

  it('counts down with simulated time', () => {
    const world = makeWorld();

    for (let i = 0; i < 60; i += 1) {
      world.step();
    }

    expect(world.roomTimeLeft).toBeCloseTo(44, 9);
  });

  it('never goes below zero', () => {
    const world = makeWorld();
    world.time = roomConfig.durationSeconds + 5;

    expect(world.time).toBeGreaterThan(roomConfig.durationSeconds);
    expect(world.roomTimeLeft).toBe(0);
  });
});
