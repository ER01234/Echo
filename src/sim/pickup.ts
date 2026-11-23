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
  value = shardDrop.value,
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
