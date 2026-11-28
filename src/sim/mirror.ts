import { mirrorConfig } from '../data/mirror';
import type { PaletteColor } from '../data/palette';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponDefinition, WeaponId } from '../data/weapons';
import { damagePlayer } from './player';
import type { Entity } from './entity';
import { Team } from './entity';
import { spawnEnemyProjectile } from './enemy-projectile';
import { orbitBladePositions } from './weapon';
import type { EquippedWeapon } from './weapon-state';
import { createWeaponState } from './weapon-state';
import type { World } from './world';

const TWO_PI = Math.PI * 2;
const TIMER_EPSILON = 1e-9;

/**
 * Hostile mirror copy of the player's Echo (task 4.2).
 *
 * docs/02 section 9 describes the third boss as an entity that copies the
 * player's build and mirrors the Echo. The copy is a separate sim entity: it
 * flies like the Echo, fires the copied weapons in the player's colours, is
 * invulnerable like a ghost, and evaporates when its timer runs out.
 */
export interface MirrorState {
  readonly entity: Entity;
  /** Echo name shown above the ghost, or a fallback label. */
  readonly name: string;
  /** Copied weapons with their own cooldowns and orbit angles. */
  readonly weapons: EquippedWeapon[];
  /** Damage multiplier taken from the boss phase. */
  readonly power: number;
  /** Full lifetime, seconds; the renderer can fade by `remaining / lifetime`. */
  readonly lifetime: number;
  remaining: number;
}

export interface MirrorSpawnOptions {
  readonly weapons: readonly WeaponId[];
  readonly name: string;
  readonly power: number;
  readonly lifetime: number;
  readonly x: number;
  readonly y: number;
}

function isKnownWeapon(id: string): id is WeaponId {
  return Object.hasOwn(weaponDefinitions, id);
}

/** Remove the active copy and return its body to the pool. */
export function despawnMirror(world: World): void {
  const mirror = world.mirror;

  if (mirror === null) {
    return;
  }

  world.despawn(mirror.entity);
  world.mirror = null;
}

/**
 * Spawn a hostile copy next to the boss.
 *
 * An existing copy is removed first, so a second mirror action never stacks two
 * ghosts on the arena. Returns null when the entity pool is exhausted.
 */
export function spawnMirror(world: World, options: MirrorSpawnOptions): MirrorState | null {
  despawnMirror(world);

  const entity = world.spawn('echo', options.x, options.y, {
    team: Team.Enemy,
    hp: 1,
    radius: mirrorConfig.radius,
  });

  if (entity === null) {
    return null;
  }

  const mirror: MirrorState = {
    entity,
    name: options.name,
    weapons: options.weapons.filter(isKnownWeapon).map(createWeaponState),
    power: Number.isFinite(options.power) ? Math.max(0, options.power) : 0,
    lifetime: Math.max(0.1, options.lifetime),
    remaining: Math.max(0.1, options.lifetime),
  };

  world.mirror = mirror;

  return mirror;
}

function decay(timer: number, dt: number): number {
  const next = timer - dt;

  return next <= TIMER_EPSILON ? 0 : next;
}

function aimAtPlayer(
  world: World,
  mirror: MirrorState,
): { dx: number; dy: number; distance: number } {
  const player = world.player;

  if (player === null) {
    return { dx: 0, dy: 0, distance: 0 };
  }

  const dx = player.entity.x - mirror.entity.x;
  const dy = player.entity.y - mirror.entity.y;

  return { dx, dy, distance: Math.hypot(dx, dy) };
}

function moveMirror(world: World, mirror: MirrorState): void {
  const player = world.player;
  const entity = mirror.entity;

  if (player === null || !player.alive) {
    entity.vx = 0;
    entity.vy = 0;
    return;
  }

  const { dx, dy, distance } = aimAtPlayer(world, mirror);

  if (distance <= TIMER_EPSILON) {
    entity.vx = 0;
    entity.vy = 0;
    return;
  }

  const dirX = dx / distance;
  const dirY = dy / distance;
  let moveX = 0;
  let moveY = 0;
  let speed = mirrorConfig.speed;

  if (distance > mirrorConfig.keepDistance + 20) {
    moveX = dirX;
    moveY = dirY;
  } else if (distance < mirrorConfig.fleeDistance) {
    moveX = -dirX;
    moveY = -dirY;
  } else {
    const sign = entity.id % 2 === 0 ? 1 : -1;

    moveX = -dirY * sign;
    moveY = dirX * sign;
    speed *= 0.4;
  }

  entity.vx = moveX * speed;
  entity.vy = moveY * speed;
}

function shootProjectile(world: World, mirror: MirrorState, definition: WeaponDefinition): void {
  const { dx, dy, distance } = aimAtPlayer(world, mirror);

  if (distance <= TIMER_EPSILON) {
    return;
  }

  if (definition.kind === 'projectile') {
    spawnEnemyProjectile(world, {
      x: mirror.entity.x,
      y: mirror.entity.y,
      dirX: dx / distance,
      dirY: dy / distance,
      speed: definition.projectileSpeed,
      radius: definition.projectileRadius,
      damage: mirrorConfig.shotDamage * mirror.power,
      lifetime: definition.projectileLifetime,
      color: definition.color,
    });
    return;
  }

  if (definition.kind === 'summon') {
    const spec = definition.summon;

    spawnEnemyProjectile(world, {
      x: mirror.entity.x,
      y: mirror.entity.y,
      dirX: dx / distance,
      dirY: dy / distance,
      speed: spec.projectileSpeed,
      radius: spec.projectileRadius,
      damage: mirrorConfig.shotDamage * mirror.power,
      lifetime: spec.projectileLifetime,
      color: definition.color,
    });
  }
}

/** Generic hostile bolt for weapons the mirror cannot fully reproduce. */
function shootFallback(
  world: World,
  mirror: MirrorState,
  color: PaletteColor,
  spec: { readonly speed: number; readonly radius: number; readonly lifetime: number },
): void {
  const { dx, dy, distance } = aimAtPlayer(world, mirror);

  if (distance <= TIMER_EPSILON) {
    return;
  }

  spawnEnemyProjectile(world, {
    x: mirror.entity.x,
    y: mirror.entity.y,
    dirX: dx / distance,
    dirY: dy / distance,
    speed: spec.speed,
    radius: spec.radius,
    damage: mirrorConfig.shotDamage * mirror.power,
    lifetime: spec.lifetime,
    color,
  });
}

function updateMirrorWeapons(world: World, mirror: MirrorState): void {
  const player = world.player;

  if (player === null || !player.alive) {
    return;
  }

  for (const weapon of mirror.weapons) {
    weapon.cooldown = decay(weapon.cooldown, world.fixedStep);

    const definition: WeaponDefinition = weaponDefinitions[weapon.id];

    switch (definition.kind) {
      case 'projectile':
        if (weapon.cooldown <= TIMER_EPSILON) {
          shootProjectile(world, mirror, definition);
          weapon.cooldown = definition.cooldownMultiplier;
        }
        break;
      case 'summon':
        if (weapon.cooldown <= TIMER_EPSILON) {
          shootProjectile(world, mirror, definition);
          weapon.cooldown = mirrorConfig.summonInterval;
        }
        break;
      case 'chain':
      case 'trail':
      case 'aura': {
        if (weapon.cooldown > TIMER_EPSILON) {
          break;
        }

        const fallback = mirrorConfig.fallbackProjectile;

        shootFallback(world, mirror, definition.color, fallback);
        weapon.cooldown = fallback.cooldown;
        break;
      }
      case 'orbit': {
        const spec = definition.orbit;

        weapon.angle = (weapon.angle + spec.angularSpeed * world.fixedStep) % TWO_PI;

        if (weapon.cooldown > TIMER_EPSILON) {
          break;
        }

        const blades = orbitBladePositions(
          mirror.entity.x,
          mirror.entity.y,
          mirrorConfig.orbitRadius,
          spec.count,
          weapon.angle,
        );
        const reach = mirrorConfig.orbitBladeRadius + player.entity.radius;
        let inside = false;

        for (const blade of blades) {
          const dx = player.entity.x - blade.x;
          const dy = player.entity.y - blade.y;

          if (dx * dx + dy * dy <= reach * reach) {
            inside = true;
            break;
          }
        }

        if (inside) {
          damagePlayer(player, mirrorConfig.shotDamage * mirror.power);
          weapon.cooldown = mirrorConfig.orbitInterval;
        }
        break;
      }
    }
  }
}

/**
 * Advance the hostile copy by one fixed step.
 *
 * Without a living player the ghost stops firing and simply drifts out its
 * lifetime; when the timer or the body runs out it is removed from the world.
 */
export function updateMirror(world: World): void {
  const mirror = world.mirror;

  if (mirror === null) {
    return;
  }

  if (!mirror.entity.active) {
    world.mirror = null;
    return;
  }

  mirror.remaining -= world.fixedStep;

  if (mirror.remaining <= TIMER_EPSILON) {
    despawnMirror(world);
    return;
  }

  moveMirror(world, mirror);
  updateMirrorWeapons(world, mirror);
}
