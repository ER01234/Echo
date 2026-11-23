import { botConfig } from '../src/data/bot';
import type { InputState } from '../src/sim/input';
import { noInput } from '../src/sim/input';
import type { World } from '../src/sim/world';

interface Nearest {
  readonly dx: number;
  readonly dy: number;
  readonly distance: number;
}

function toward(dx: number, dy: number): InputState {
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return noInput;
  }

  return { moveX: dx / distance, moveY: dy / distance, dash: false };
}

function nearestEnemy(world: World, x: number, y: number): Nearest | null {
  let best: Nearest | null = null;

  for (const enemy of world.enemies) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = enemy.entity.x - x;
    const dy = enemy.entity.y - y;
    const distance = Math.hypot(dx, dy);

    if (best === null || distance < best.distance) {
      best = { dx, dy, distance };
    }
  }

  return best;
}

function nearestShard(world: World, x: number, y: number): Nearest | null {
  let best: Nearest | null = null;

  for (const shard of world.shards) {
    if (!shard.entity.active) {
      continue;
    }

    const dx = shard.entity.x - x;
    const dy = shard.entity.y - y;
    const distance = Math.hypot(dx, dy);

    if (best === null || distance < best.distance) {
      best = { dx, dy, distance };
    }
  }

  return best;
}

/**
 * Stub balance-bot policy: flee the nearest enemy, otherwise grab a nearby
 * shard, otherwise drift back to the arena centre.
 *
 * This is deliberately simple. The real policy (tag priorities, upgrade
 * choices, portal decisions) arrives with the balance pass in task 5.5.
 */
export function botInput(world: World): InputState {
  const player = world.player;

  if (player === null || !player.alive) {
    return noInput;
  }

  const playerX = player.entity.x;
  const playerY = player.entity.y;
  const enemy = nearestEnemy(world, playerX, playerY);

  if (enemy !== null && enemy.distance <= botConfig.fleeRadius) {
    const away = toward(-enemy.dx, -enemy.dy);

    return {
      ...away,
      dash: enemy.distance <= botConfig.dashRadius && player.dashCooldownFor <= 0,
    };
  }

  const shard = nearestShard(world, playerX, playerY);

  if (shard !== null && shard.distance <= botConfig.shardSeekRadius) {
    return toward(shard.dx, shard.dy);
  }

  const toCentreX = world.arenaWidth / 2 - playerX;
  const toCentreY = world.arenaHeight / 2 - playerY;

  if (Math.hypot(toCentreX, toCentreY) <= botConfig.centerTolerance) {
    return noInput;
  }

  return toward(toCentreX, toCentreY);
}
