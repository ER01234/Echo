import type { PaletteColor } from '../data/palette';
import type { StatusId } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import type { ExplosionSpec, PuddleSpec } from '../data/weapons';
import type { Entity } from './entity';
import { Team } from './entity';
import { damageEnemy } from './enemy';
import { explode } from './fireball';
import { spawnPuddle } from './puddle';
import { applyStatusOnHit } from './status';
import type { World } from './world';

/** An in-flight projectile owned by the player. */
export interface ProjectileState {
  readonly entity: Entity;
  readonly damage: number;
  /** Tags of the weapon that fired it, copied into hit events. */
  readonly tags: readonly ContentTag[];
  /** Palette key for the rendered projectile. */
  readonly color: PaletteColor;
  /** Status applied by a non-lethal hit, if the weapon has one. */
  readonly onHitStatus?: StatusId;
  /** Fireball-style blast on impact or expiry. */
  readonly explosion?: ExplosionSpec;
  /** Poison puddle left on impact or expiry. */
  readonly puddle?: PuddleSpec;
  /** Seconds left before the projectile disappears. */
  lifeLeft: number;
  /** Extra enemies this projectile may still hit before it disappears. */
  pierceLeft: number;
}

export interface SpawnProjectileOptions {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  speed: number;
  radius: number;
  damage: number;
  lifetime: number;
  /** Extra targets after the first hit (the `pierce` stat). */
  pierce: number;
  /** Weapon tags, forwarded to `onHit` and `onKill`. */
  tags?: readonly ContentTag[];
  /** Palette key; defaults to the lightning shock colour. */
  color?: PaletteColor;
  /** Status applied on hit, forwarded to the status system. */
  onHitStatus?: StatusId;
  /** Payloads triggered on every impact and on lifetime expiry. */
  explosion?: ExplosionSpec;
  puddle?: PuddleSpec;
}

/**
 * Spawn a projectile moving along `(dirX, dirY)`.
 *
 * Returns `null` when the entity pool is exhausted. Invalid tuning values throw,
 * because they are programmer errors rather than runtime conditions.
 */
export function spawnProjectile(
  world: World,
  options: SpawnProjectileOptions,
): ProjectileState | null {
  const length = Math.hypot(options.dirX, options.dirY);

  if (length === 0) {
    throw new Error('spawnProjectile needs a non-zero direction');
  }

  if (!(options.speed > 0) || !(options.lifetime > 0) || options.radius < 0) {
    throw new Error('spawnProjectile needs positive speed and lifetime, non-negative radius');
  }

  if (!Number.isFinite(options.damage) || options.damage < 0) {
    throw new Error(`spawnProjectile needs finite non-negative damage, got ${options.damage}`);
  }

  if (!Number.isInteger(options.pierce) || options.pierce < 0) {
    throw new Error(`spawnProjectile needs a non-negative integer pierce, got ${options.pierce}`);
  }

  const entity = world.spawn('projectile', options.x, options.y, {
    team: Team.Player,
    hp: 1,
    radius: options.radius,
    vx: (options.dirX / length) * options.speed,
    vy: (options.dirY / length) * options.speed,
  });

  if (entity === null) {
    return null;
  }

  const projectile: ProjectileState = {
    entity,
    damage: options.damage,
    tags: options.tags ? [...options.tags] : [],
    color: options.color ?? 'shock',
    onHitStatus: options.onHitStatus,
    explosion: options.explosion,
    puddle: options.puddle,
    lifeLeft: options.lifetime,
    pierceLeft: options.pierce,
  };

  world.projectiles.push(projectile);

  return projectile;
}

/** Remove a projectile from the world and the active list. */
export function despawnProjectile(world: World, projectile: ProjectileState): boolean {
  const index = world.projectiles.indexOf(projectile);

  if (index >= 0) {
    world.projectiles.splice(index, 1);
  }

  return world.despawn(projectile.entity);
}

/**
 * Resolve a projectile's payload at an impact or expiry point.
 *
 * Payloads are independent of the direct hit: a Fireball blasts the area and a
 * Thorn leaves a puddle even when the projectile expires without hitting.
 */
function triggerPayload(world: World, projectile: ProjectileState, x: number, y: number): void {
  if (projectile.explosion !== undefined) {
    explode(
      world,
      x,
      y,
      projectile.explosion.radius,
      projectile.damage * projectile.explosion.damageMultiplier,
      projectile.color,
      projectile.explosion,
      projectile.entity.id,
      projectile.tags,
    );
  }

  if (projectile.puddle !== undefined) {
    spawnPuddle(world, x, y, projectile.puddle, projectile.tags);
  }
}

/**
 * Age projectiles and resolve their hits against the spatial grid.
 *
 * Runs after bodies have moved and the grid has been rebuilt, so collisions use
 * the same positions the renderer will show. Hits are applied in grid order,
 * which keeps multi-pierce results deterministic.
 */
export function updateProjectiles(world: World): void {
  for (let i = world.projectiles.length - 1; i >= 0; i -= 1) {
    const projectile = world.projectiles[i];

    if (!projectile.entity.active) {
      world.projectiles.splice(i, 1);
      continue;
    }

    projectile.lifeLeft -= world.fixedStep;

    if (projectile.lifeLeft <= 0) {
      triggerPayload(world, projectile, projectile.entity.x, projectile.entity.y);
      despawnProjectile(world, projectile);
      continue;
    }

    const hitIds = world.grid.queryCircle(
      projectile.entity.x,
      projectile.entity.y,
      projectile.entity.radius,
    );
    let piercesLeft = projectile.pierceLeft;
    let consumed = false;

    for (const id of hitIds) {
      const target = world.getEntity(id);

      if (!target || !target.active || target.kind !== 'enemy') {
        continue;
      }

      // Snapshot before damage: a lethal hit recycles this pool slot, and an
      // on-kill trigger may spawn a new body into it before we emit `onHit`.
      const targetId = target.id;
      const targetX = target.x;
      const targetY = target.y;
      const dealt = damageEnemy(world, target, projectile.damage, {
        sourceId: projectile.entity.id,
        tags: projectile.tags,
        sourceX: projectile.entity.x,
        sourceY: projectile.entity.y,
      });

      if (dealt > 0) {
        world.emit({
          type: 'onHit',
          sourceId: projectile.entity.id,
          targetId,
          amount: dealt,
          tags: projectile.tags,
          x: targetX,
          y: targetY,
        });
      }

      if (projectile.onHitStatus !== undefined) {
        applyStatusOnHit(world, {
          targetId,
          statusId: projectile.onHitStatus,
          x: targetX,
          y: targetY,
          sourceId: projectile.entity.id,
          tags: projectile.tags,
        });
      }

      triggerPayload(world, projectile, targetX, targetY);

      if (piercesLeft > 0) {
        piercesLeft -= 1;
        continue;
      }

      consumed = true;
      break;
    }

    if (consumed) {
      despawnProjectile(world, projectile);
    } else {
      projectile.pierceLeft = piercesLeft;
    }
  }
}
