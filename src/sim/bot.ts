import { botConfig } from '../data/bot';
import type { InputState } from './input';
import { noInput } from './input';
import type { PlayerState } from './player';
import type { World } from './world';

/**
 * Pure balance-bot policy, shared by the Node tooling (`tools/run-sim.ts`) and
 * the browser soak (`?bot=1`).
 *
 * It lives in `src/sim/` because it only reads a `World` and returns an
 * `InputState`: no Phaser, no clock, no DOM, so the simulation purity rules
 * still hold. `tools/bot.ts` re-exports it for the existing imports.
 */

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

/** Point the bot should run away from this frame, if it stands in a danger zone. */
interface Escape {
  readonly fromX: number;
  readonly fromY: number;
}

/**
 * Damaging floor pools and wind-up circles the bot is inside.
 *
 * The bot is intentionally simple, but standing in a poison pool or under an
 * exploding Bomber is a decision no player makes: stepping out of the zone is
 * part of "do not stand still", not a smarter combat AI.
 */
function escapeZone(world: World, player: PlayerState): Escape | null {
  const x = player.entity.x;
  const y = player.entity.y;
  const radius = player.entity.radius;

  for (const hazard of world.hazards) {
    const dx = x - hazard.x;
    const dy = y - hazard.y;

    if (Math.hypot(dx, dy) <= hazard.radius + radius + botConfig.hazardMargin) {
      return { fromX: hazard.x, fromY: hazard.y };
    }
  }

  for (const enemy of world.enemies) {
    if (!enemy.entity.active || enemy.phase !== 'windup') {
      continue;
    }

    const attack = enemy.definition.attack;

    if (attack === undefined) {
      continue;
    }

    if (attack.kind === 'explode' || attack.kind === 'slam') {
      const dx = x - enemy.entity.x;
      const dy = y - enemy.entity.y;

      if (Math.hypot(dx, dy) <= attack.radius + radius + botConfig.dangerMargin) {
        return { fromX: enemy.entity.x, fromY: enemy.entity.y };
      }
    }

    if (attack.kind === 'blink') {
      const dx = x - enemy.targetX;
      const dy = y - enemy.targetY;

      if (Math.hypot(dx, dy) <= enemy.entity.radius + 8 + radius + botConfig.dangerMargin) {
        return { fromX: enemy.targetX, fromY: enemy.targetY };
      }
    }
  }

  return null;
}

/**
 * Stub balance-bot policy: flee the nearest threat, step out of a danger zone,
 * otherwise grab a nearby shard, otherwise drift back to the arena centre.
 *
 * The signature ability (Pause for the Chronicker) is cast whenever an enemy is
 * close and the cooldown allows it: without it the bot walks into the very
 * crowd it just fled from. Upgrade, portal and mutation picks live in
 * `tools/run-sim.ts`, because they only happen between rooms.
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
    const ability = player.abilityCooldownFor <= 0 && enemy.distance <= botConfig.abilityRadius;

    return {
      ...toward(-enemy.dx, -enemy.dy),
      dash: enemy.distance <= botConfig.dashRadius && player.dashCooldownFor <= 0,
      ability,
    };
  }

  const zone = escapeZone(world, player);

  if (zone !== null) {
    const dx = playerX - zone.fromX;
    const dy = playerY - zone.fromY;

    if (dx === 0 && dy === 0) {
      return toward(-player.facingX, -player.facingY);
    }

    return toward(dx, dy);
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
