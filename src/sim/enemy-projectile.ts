import type { PaletteColor } from '../data/palette';
import type { Entity } from './entity';
import { Team } from './entity';
import { damagePlayer } from './player';
import type { World } from './world';

/** An in-flight projectile owned by an enemy. */
export interface EnemyProjectileState {
  readonly entity: Entity;
  readonly damage: number;
  readonly color: PaletteColor;
  /** Seconds left before the projectile disappears. */
  lifeLeft: number;
}

export interface SpawnEnemyProjectileOptions {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
  readonly lifetime: number;
  readonly color: PaletteColor;
}

const TIMER_EPSILON = 1e-9;

/**
 * Spawn a hostile projectile moving along `(dirX, dirY)`.
 *
 * Enemy projectiles are separate from the player's list: `updateProjectiles`
 * resolves player shots against enemies, while these resolve against the
 * player only. Returns `null` when the entity pool is exhausted.
 */
export function spawnEnemyProjectile(
  world: World,
  options: SpawnEnemyProjectileOptions,
): EnemyProjectileState | null {
  const length = Math.hypot(options.dirX, options.dirY);

  if (length === 0) {
    throw new Error('spawnEnemyProjectile needs a non-zero direction');
  }

  if (!(options.speed > 0) || !(options.lifetime > 0) || options.radius <= 0) {
    throw new Error('spawnEnemyProjectile needs positive speed, lifetime and radius');
  }

  if (!Number.isFinite(options.damage) || options.damage < 0) {
    throw new Error(`spawnEnemyProjectile needs finite non-negative damage, got ${options.damage}`);
  }

  const entity = world.spawn('projectile', options.x, options.y, {
    team: Team.Enemy,
    hp: 1,
    radius: options.radius,
    vx: (options.dirX / length) * options.speed,
    vy: (options.dirY / length) * options.speed,
  });

  if (entity === null) {
    return null;
  }

  const projectile: EnemyProjectileState = {
    entity,
    damage: options.damage,
    color: options.color,
    lifeLeft: options.lifetime,
  };

  world.enemyProjectiles.push(projectile);

  return projectile;
}

/** Remove a projectile from the world and the active list. */
export function despawnEnemyProjectile(world: World, projectile: EnemyProjectileState): boolean {
  const index = world.enemyProjectiles.indexOf(projectile);

  if (index >= 0) {
    world.enemyProjectiles.splice(index, 1);
  }

  return world.despawn(projectile.entity);
}

/**
 * Age enemy projectiles and resolve their hits against the player.
 *
 * Runs after body integration, so positions match what the renderer shows.
 * A projectile is consumed even when the player is invulnerable: the hit
 * happened, it just dealt no damage.
 */
export function updateEnemyProjectiles(world: World): void {
  const player = world.player;

  for (let i = world.enemyProjectiles.length - 1; i >= 0; i -= 1) {
    const projectile = world.enemyProjectiles[i];

    if (!projectile.entity.active) {
      world.enemyProjectiles.splice(i, 1);
      continue;
    }

    projectile.lifeLeft -= world.fixedStep;

    if (projectile.lifeLeft <= TIMER_EPSILON) {
      despawnEnemyProjectile(world, projectile);
      continue;
    }

    if (player === null || !player.alive) {
      continue;
    }

    const dx = projectile.entity.x - player.entity.x;
    const dy = projectile.entity.y - player.entity.y;
    const reach = projectile.entity.radius + player.entity.radius;

    if (dx * dx + dy * dy > reach * reach) {
      continue;
    }

    damagePlayer(player, projectile.damage);
    despawnEnemyProjectile(world, projectile);
  }
}
