import type { StatusId } from '../data/statuses';
import type { PuddleSpec } from '../data/weapons';
import type { ContentTag } from '../data/tags';
import { applyStatus } from './status';
import type { World } from './world';

/** A poison puddle left by the Poison Thorns weapon. */
export interface PuddleState {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly status: StatusId;
  readonly tags: readonly ContentTag[];
  readonly tickInterval: number;
  remaining: number;
  tickTimer: number;
}

export function spawnPuddle(
  world: World,
  x: number,
  y: number,
  spec: PuddleSpec,
  tags: readonly ContentTag[],
): PuddleState {
  const puddle: PuddleState = {
    x,
    y,
    radius: spec.radius,
    status: spec.status,
    tags: [...tags],
    tickInterval: spec.tickInterval,
    remaining: spec.duration,
    tickTimer: spec.tickInterval,
  };

  world.puddles.push(puddle);

  return puddle;
}

/**
 * Apply the puddle's status to every enemy standing in it once per tick.
 *
 * The puddle itself deals no damage; Poison handles the damage over time, so a
 * puddle creates stacks while the enemy stays in the area and stops refreshing
 * once it leaves.
 */
export function updatePuddles(world: World): void {
  const dt = world.fixedStep;

  for (let index = world.puddles.length - 1; index >= 0; index -= 1) {
    const puddle = world.puddles[index];

    puddle.remaining -= dt;
    puddle.tickTimer -= dt;

    if (puddle.tickTimer <= 1e-9) {
      puddle.tickTimer += puddle.tickInterval;

      for (const enemy of world.enemies) {
        if (!enemy.entity.active) {
          continue;
        }

        const dx = enemy.entity.x - puddle.x;
        const dy = enemy.entity.y - puddle.y;

        if (dx * dx + dy * dy <= puddle.radius * puddle.radius) {
          applyStatus(world, enemy, puddle.status, { tags: puddle.tags });
        }
      }
    }

    if (puddle.remaining <= 1e-9) {
      world.puddles.splice(index, 1);
    }
  }
}
