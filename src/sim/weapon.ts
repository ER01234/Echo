import type { WeaponId } from '../data/weapons';
import { weaponDefinitions } from '../data/weapons';
import { rollDamage } from './damage';
import type { EnemyState } from './enemy';
import type { PlayerState } from './player';
import { spawnProjectile } from './projectile';
import type { World } from './world';

/** Below this the attack cooldown counts as elapsed despite float residue. */
const TIMER_EPSILON = 1e-9;

function findNearestEnemy(world: World, player: PlayerState, range: number): EnemyState | null {
  const playerX = player.entity.x;
  const playerY = player.entity.y;
  const rangeSquared = range * range;
  let best: EnemyState | null = null;
  let bestSquared = rangeSquared;

  for (const enemy of world.enemies) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = enemy.entity.x - playerX;
    const dy = enemy.entity.y - playerY;
    const distanceSquared = dx * dx + dy * dy;

    if (distanceSquared <= bestSquared) {
      best = enemy;
      bestSquared = distanceSquared;
    }
  }

  return best;
}

/**
 * Auto-aimed weapon update, run once per fixed step.
 *
 * The weapon finds the closest live enemy inside its aim range and fires a
 * projectile at it whenever `attackSpeed` allows. Damage and pierce come from
 * the player's `StatBlock`, so upgrades apply without touching this module.
 */
export function updateWeapon(world: World, weaponId: WeaponId = 'sparkWand'): void {
  const player = world.player;

  if (player === null || !player.alive) {
    return;
  }

  const nextCooldown = player.attackCooldownFor - world.fixedStep;
  player.attackCooldownFor = nextCooldown <= TIMER_EPSILON ? 0 : nextCooldown;

  if (player.attackCooldownFor > 0) {
    return;
  }

  const definition = weaponDefinitions[weaponId];
  const target = findNearestEnemy(world, player, definition.aimRange);

  if (target === null) {
    return;
  }

  const dx = target.entity.x - player.entity.x;
  const dy = target.entity.y - player.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return;
  }

  const roll = rollDamage(player.stats, world.rng, definition.damageMultiplier);
  const spawnOffset = player.entity.radius + definition.projectileRadius;

  spawnProjectile(world, {
    x: player.entity.x + (dx / distance) * spawnOffset,
    y: player.entity.y + (dy / distance) * spawnOffset,
    dirX: dx / distance,
    dirY: dy / distance,
    speed: definition.projectileSpeed,
    radius: definition.projectileRadius,
    damage: roll.amount,
    lifetime: definition.projectileLifetime,
    pierce: player.stats.get('pierce'),
    tags: [definition.tag],
    onHitStatus: definition.onHitStatus,
  });

  player.attackCooldownFor = 1 / Math.max(0.01, player.stats.get('attackSpeed'));
}
