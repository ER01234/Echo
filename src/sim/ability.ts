import type { AbilityDefinition } from '../data/abilities';
import { abilityDefinitions } from '../data/abilities';
import { spawnEffect } from './effects';
import type { EnemyState } from './enemy';
import { damageEnemy } from './enemy';
import { rollDamage } from './damage';
import type { PlayerState } from './player';
import { applyStatus } from './status';
import { raiseSpirits } from './summon';
import type { World } from './world';

const TIMER_EPSILON = 1e-9;

/**
 * Signature abilities (task 4.4).
 *
 * docs/02 section 8 gives every character one ability on `Q` / right mouse with
 * a 12-20 second cooldown. The simulation reads the player's `abilityId` and the
 * matching definition; the renderer only reads the cooldown back for the HUD.
 */

function enemiesInRadius(world: World, x: number, y: number, radius: number): EnemyState[] {
  const radiusSquared = radius * radius;

  return world.enemies.filter((enemy) => {
    if (!enemy.entity.active) {
      return false;
    }

    const dx = enemy.entity.x - x;
    const dy = enemy.entity.y - y;

    return dx * dx + dy * dy <= radiusSquared;
  });
}

/**
 * Cast the player's ability.
 *
 * Returns true when something happened. A cast during cooldown, while dead or
 * with an unknown ability does nothing and keeps the cooldown untouched, so a
 * held key cannot drain the timer.
 */
export function activateAbility(world: World, player: PlayerState): boolean {
  if (!player.alive) {
    return false;
  }

  if (player.abilityCooldownFor > TIMER_EPSILON) {
    return false;
  }

  const definition: AbilityDefinition | undefined = abilityDefinitions[player.abilityId];

  if (definition === undefined) {
    return false;
  }

  switch (definition.kind) {
    case 'pause': {
      world.slowEnemies(definition.timeScale, definition.duration);
      spawnEffect(world, {
        x: player.entity.x,
        y: player.entity.y,
        radius: 260,
        color: definition.color,
        duration: 0.45,
      });
      break;
    }
    case 'flash': {
      const tags = definition.tag === undefined ? [] : [definition.tag];
      const roll = rollDamage(player.stats, world.rng, definition.damageMultiplier);
      const targets = enemiesInRadius(world, player.entity.x, player.entity.y, definition.radius);

      for (const enemy of targets) {
        const dealt = damageEnemy(world, enemy.entity, roll.amount, {
          sourceId: player.entity.id,
          tags,
        });

        if (dealt > 0) {
          world.emit({
            type: 'onHit',
            sourceId: player.entity.id,
            targetId: enemy.entity.id,
            amount: dealt,
            tags,
            x: enemy.entity.x,
            y: enemy.entity.y,
          });
        }

        if (enemy.entity.active) {
          applyStatus(world, enemy, definition.status, {
            sourceId: player.entity.id,
            tags,
          });
        }
      }

      spawnEffect(world, {
        x: player.entity.x,
        y: player.entity.y,
        radius: definition.radius,
        color: definition.color,
        duration: 0.35,
      });
      break;
    }
    case 'raise': {
      raiseSpirits(world, player, definition);
      spawnEffect(world, {
        x: player.entity.x,
        y: player.entity.y,
        radius: definition.followDistance + 30,
        color: definition.color,
        duration: 0.5,
      });
      break;
    }
    case 'bastion': {
      player.shieldHp = definition.shield;
      player.shieldFor = definition.duration;

      const tags = definition.tag === undefined ? [] : [definition.tag];

      for (const enemy of enemiesInRadius(
        world,
        player.entity.x,
        player.entity.y,
        definition.pulseRadius,
      )) {
        applyStatus(world, enemy, 'slow', { sourceId: player.entity.id, tags });
      }

      spawnEffect(world, {
        x: player.entity.x,
        y: player.entity.y,
        radius: definition.pulseRadius,
        color: definition.color,
        duration: 0.4,
      });
      break;
    }
  }

  player.abilityCooldownFor = definition.cooldown;

  world.recordEvent({
    type: 'ability',
    ability: player.abilityId,
    x: player.entity.x,
    y: player.entity.y,
  });

  return true;
}

/**
 * Honour the ability button once per fixed step.
 *
 * Called from `World.step` before the enemy update, so a Pause takes effect on
 * the same step it was requested.
 */
export function updateAbility(world: World, requested: boolean): void {
  const player = world.player;

  if (!requested || player === null) {
    return;
  }

  activateAbility(world, player);
}
