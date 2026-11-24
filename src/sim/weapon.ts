import type { WeaponDefinition, WeaponId } from '../data/weapons';
import { weaponDefinitions } from '../data/weapons';
import { playerLimits } from '../data/player';
import { rollDamage } from './damage';
import type { EnemyState } from './enemy';
import { damageEnemy } from './enemy';
import type { PlayerState } from './player';
import { spawnProjectile } from './projectile';
import { ensureSummons, updateSummons } from './summon';
import type { EquippedWeapon } from './weapon-state';
import { createWeaponState } from './weapon-state';
import type { World } from './world';

export type { EquippedWeapon } from './weapon-state';
export { createWeaponState } from './weapon-state';

const TIMER_EPSILON = 1e-9;
const TWO_PI = Math.PI * 2;

/** Four weapon slots from docs/02-game-design.md, section 7. */
export const MAX_WEAPONS = playerLimits.maxWeapons;

/**
 * Equip a weapon if a slot is free and it is not already owned.
 *
 * The weapon's tag joins the build immediately, so resonance sees a new weapon
 * even before the next room. Returns false when the loadout is full or the
 * weapon is a duplicate.
 */
export function equipWeapon(player: PlayerState, id: WeaponId): boolean {
  if (player.weapons.length >= MAX_WEAPONS) {
    return false;
  }

  if (player.weapons.some((weapon) => weapon.id === id)) {
    return false;
  }

  player.weapons.push(createWeaponState(id));
  player.tags.add([weaponDefinitions[id].tag]);

  return true;
}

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

function decay(timer: number, dt: number): number {
  const next = timer - dt;

  return next <= TIMER_EPSILON ? 0 : next;
}

/** Blade positions for rendering and hit tests; shared by sim and scene. */
export function orbitBladePositions(
  x: number,
  y: number,
  radius: number,
  count: number,
  angle: number,
): Array<{ readonly x: number; readonly y: number }> {
  const positions: Array<{ readonly x: number; readonly y: number }> = [];

  for (let index = 0; index < count; index += 1) {
    const bladeAngle = angle + (index / count) * TWO_PI;

    positions.push({
      x: x + Math.cos(bladeAngle) * radius,
      y: y + Math.sin(bladeAngle) * radius,
    });
  }

  return positions;
}

function updateProjectileWeapon(world: World, player: PlayerState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];

  if (definition.kind !== 'projectile') {
    return;
  }

  if (weapon.cooldown > 0) {
    return;
  }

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
  const projectile = spawnProjectile(world, {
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
    color: definition.color,
    onHitStatus: definition.onHitStatus,
    explosion: definition.explosion,
    puddle: definition.puddle,
  });

  if (projectile !== null) {
    weapon.cooldown =
      definition.cooldownMultiplier / Math.max(0.01, player.stats.get('attackSpeed'));
  }
}

function updateOrbitWeapon(world: World, player: PlayerState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];

  if (definition.kind !== 'orbit') {
    return;
  }

  const spec = definition.orbit;
  weapon.angle = (weapon.angle + spec.angularSpeed * world.fixedStep) % TWO_PI;

  if (weapon.cooldown > 0) {
    return;
  }

  const targets = new Set<EnemyState>();

  for (const blade of orbitBladePositions(
    player.entity.x,
    player.entity.y,
    spec.radius,
    spec.count,
    weapon.angle,
  )) {
    for (const enemy of world.enemies) {
      if (!enemy.entity.active) {
        continue;
      }

      const dx = enemy.entity.x - blade.x;
      const dy = enemy.entity.y - blade.y;
      const reach = spec.bladeRadius + enemy.entity.radius;

      if (dx * dx + dy * dy <= reach * reach) {
        targets.add(enemy);
      }
    }
  }

  if (targets.size === 0) {
    return;
  }

  const roll = rollDamage(player.stats, world.rng, definition.damageMultiplier);

  for (const target of targets) {
    const targetId = target.entity.id;
    const targetX = target.entity.x;
    const targetY = target.entity.y;
    const dealt = damageEnemy(world, target.entity, roll.amount, { tags: [definition.tag] });

    if (dealt > 0) {
      world.emit({
        type: 'onHit',
        sourceId: player.entity.id,
        targetId,
        amount: dealt,
        tags: [definition.tag],
        x: targetX,
        y: targetY,
      });
    }
  }

  weapon.cooldown = spec.hitInterval;
}

function updateSummonWeapon(world: World, player: PlayerState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];

  if (definition.kind !== 'summon') {
    return;
  }

  ensureSummons(world, player, weapon.id, definition);
}

/**
 * Advance every equipped weapon by one fixed step.
 *
 * A weapon only spends its cooldown when it actually acts, so an empty arena
 * does not delay the first shot when an enemy appears. Summons are updated once
 * after all equipment has had a chance to spawn missing spirits.
 */
export function updateWeapons(world: World): void {
  const player = world.player;

  if (player === null || !player.alive) {
    return;
  }

  for (const weapon of player.weapons) {
    weapon.cooldown = decay(weapon.cooldown, world.fixedStep);
    const definition = weaponDefinitions[weapon.id];

    switch (definition.kind) {
      case 'projectile':
        updateProjectileWeapon(world, player, weapon);
        break;
      case 'orbit':
        updateOrbitWeapon(world, player, weapon);
        break;
      case 'summon':
        updateSummonWeapon(world, player, weapon);
        break;
    }
  }

  updateSummons(world);
}
