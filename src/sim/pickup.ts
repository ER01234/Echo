import { shardDrop } from '../data/loot';
import type { Entity } from './entity';
import { Team } from './entity';
import type { World } from './world';

/** One shard lying on the ground, waiting for collection (task 1.6). */
export interface ShardState {
  readonly entity: Entity;
  readonly value: number;
}

/**
 * Drop one shard at a world position. Returns `null` when the entity pool is
 * full, which is not fatal: the kill still happened, the reward is lost.
 */
export function spawnShard(
  world: World,
  x: number,
  y: number,
  value: number = shardDrop.value,
): ShardState | null {
  const entity = world.spawn('pickup', x, y, {
    team: Team.Neutral,
    hp: 1,
    radius: shardDrop.radius,
  });

  if (entity === null) {
    return null;
  }

  const shard: ShardState = { entity, value };

  world.shards.push(shard);

  return shard;
}

/** Remove a shard from the world and the active list. */
export function despawnShard(world: World, shard: ShardState): boolean {
  const index = world.shards.indexOf(shard);

  if (index >= 0) {
    world.shards.splice(index, 1);
  }

  return world.despawn(shard.entity);
}

/**
 * Magnet and collection, run once per fixed step.
 *
 * Shards inside `pickupRadius` are pulled toward the player at
 * `shardDrop.pullSpeed`; touching the player collects them into
 * `world.shardsCollected`. Without a live player shards stay where they fell.
 */
export function updateShards(world: World): void {
  const player = world.player;

  if (player === null || !player.alive) {
    for (const shard of world.shards) {
      shard.entity.vx = 0;
      shard.entity.vy = 0;
    }

    return;
  }

  const pickupRadius = player.stats.get('pickupRadius');
  const playerX = player.entity.x;
  const playerY = player.entity.y;

  for (let i = world.shards.length - 1; i >= 0; i -= 1) {
    const shard = world.shards[i];

    if (!shard.entity.active) {
      world.shards.splice(i, 1);
      continue;
    }

    const dx = playerX - shard.entity.x;
    const dy = playerY - shard.entity.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= player.entity.radius + shard.entity.radius) {
      world.shardsCollected += shard.value;
      world.recordEvent({
        type: 'pickup',
        x: shard.entity.x,
        y: shard.entity.y,
        value: shard.value,
      });
      despawnShard(world, shard);
      continue;
    }

    if (distance <= pickupRadius) {
      shard.entity.vx = (dx / distance) * shardDrop.pullSpeed;
      shard.entity.vy = (dy / distance) * shardDrop.pullSpeed;
    } else {
      shard.entity.vx = 0;
      shard.entity.vy = 0;
    }
  }
}
