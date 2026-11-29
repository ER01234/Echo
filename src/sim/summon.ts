import type { RaiseAbilityDefinition } from '../data/abilities';
import type { PaletteColor } from '../data/palette';
import type { ContentTag } from '../data/tags';
import type { SummonWeaponDefinition, WeaponId } from '../data/weapons';
import { rollDamage } from './damage';
import type { EnemyState } from './enemy';
import type { Entity } from './entity';
import { Team } from './entity';
import type { PlayerState } from './player';
import { spawnProjectile } from './projectile';
import { resonanceSummonFireIntervalMultiplier } from './resonance';
import type { World } from './world';

const TWO_PI = Math.PI * 2;
const TIMER_EPSILON = 1e-9;

/**
 * Combat profile of one spirit.
 *
 * The Summon weapon and the Necromancer's Raise ability share the same firing
 * code, so a spirit carries its own numbers instead of looking up a weapon.
 */
export interface SummonProfile {
  readonly count: number;
  readonly followDistance: number;
  readonly followSpeed: number;
  readonly range: number;
  readonly fireInterval: number;
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileLifetime: number;
  readonly damageMultiplier: number;
  readonly tag: ContentTag;
  readonly color: PaletteColor;
}

/** One friendly spirit spawned by a weapon or an ability. */
export interface SummonState {
  readonly entity: Entity;
  /** Source weapon, or null for an ability spirit. */
  readonly weaponId: WeaponId | null;
  readonly profile: SummonProfile;
  /** Slot drives its position around the player. */
  readonly slot: number;
  cooldown: number;
  /** Seconds left for an ability spirit; Infinity for a weapon spirit. */
  remaining: number;
}

function findNearestEnemy(world: World, x: number, y: number, range: number): EnemyState | null {
  const rangeSquared = range * range;
  let best: EnemyState | null = null;
  let bestSquared = rangeSquared;

  for (const enemy of world.enemies) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = enemy.entity.x - x;
    const dy = enemy.entity.y - y;
    const distanceSquared = dx * dx + dy * dy;

    if (distanceSquared <= bestSquared) {
      best = enemy;
      bestSquared = distanceSquared;
    }
  }

  return best;
}

function profileFromWeapon(definition: SummonWeaponDefinition): SummonProfile {
  const spec = definition.summon;

  return {
    count: spec.count,
    followDistance: spec.followDistance,
    followSpeed: spec.followSpeed,
    range: spec.range,
    fireInterval: spec.fireInterval,
    projectileSpeed: spec.projectileSpeed,
    projectileRadius: spec.projectileRadius,
    projectileLifetime: spec.projectileLifetime,
    damageMultiplier: definition.damageMultiplier,
    tag: definition.tag,
    color: definition.color,
  };
}

function spawnSpirit(
  world: World,
  player: PlayerState,
  profile: SummonProfile,
  slot: number,
  weaponId: WeaponId | null,
  remaining: number,
): SummonState | null {
  const angle = (slot / profile.count) * TWO_PI + Math.PI;
  const x = player.entity.x + Math.cos(angle) * profile.followDistance;
  const y = player.entity.y + Math.sin(angle) * profile.followDistance;
  const entity = world.spawn('summon', x, y, {
    team: Team.Player,
    hp: 1,
    radius: 8,
  });

  if (entity === null) {
    return null;
  }

  const summon: SummonState = {
    entity,
    weaponId,
    profile,
    slot,
    cooldown: 0,
    remaining,
  };

  world.summons.push(summon);

  return summon;
}

/** Drop spirits that died or were removed from the world. */
function pruneSummons(world: World): void {
  for (let index = world.summons.length - 1; index >= 0; index -= 1) {
    if (!world.summons[index].entity.active) {
      world.summons.splice(index, 1);
    }
  }
}

/** Spawn any missing spirits for an equipped summon weapon. */
export function ensureSummons(
  world: World,
  player: PlayerState,
  weaponId: WeaponId,
  definition: SummonWeaponDefinition,
): void {
  if (!player.alive) {
    return;
  }

  pruneSummons(world);

  const owned = world.summons.filter((summon) => summon.weaponId === weaponId);
  const profile = profileFromWeapon(definition);

  for (let slot = 0; slot < profile.count; slot += 1) {
    if (owned.some((summon) => summon.slot === slot)) {
      continue;
    }

    if (spawnSpirit(world, player, profile, slot, weaponId, Number.POSITIVE_INFINITY) === null) {
      break;
    }
  }
}

/**
 * Raise temporary spirits for the Necromancer's ability.
 *
 * A recast replaces the previous batch instead of stacking, which keeps the
 * summon pool bounded. Returns how many spirits were actually spawned.
 */
export function raiseSpirits(
  world: World,
  player: PlayerState,
  definition: RaiseAbilityDefinition,
): number {
  if (!player.alive) {
    return 0;
  }

  for (let index = world.summons.length - 1; index >= 0; index -= 1) {
    const summon = world.summons[index];

    if (summon.weaponId === null) {
      world.despawn(summon.entity);
      world.summons.splice(index, 1);
    }
  }

  const profile: SummonProfile = {
    count: definition.count,
    followDistance: definition.followDistance,
    followSpeed: definition.followSpeed,
    range: definition.range,
    fireInterval: definition.fireInterval,
    projectileSpeed: definition.projectileSpeed,
    projectileRadius: definition.projectileRadius,
    projectileLifetime: definition.projectileLifetime,
    damageMultiplier: definition.damageMultiplier,
    tag: definition.tag ?? 'summon',
    color: definition.color,
  };
  let spawned = 0;

  for (let slot = 0; slot < profile.count; slot += 1) {
    if (spawnSpirit(world, player, profile, slot, null, definition.duration) === null) {
      break;
    }

    spawned += 1;
  }

  return spawned;
}

function updateSummon(world: World, summon: SummonState, player: PlayerState): void {
  if (summon.weaponId !== null && !player.weapons.some((weapon) => weapon.id === summon.weaponId)) {
    world.despawn(summon.entity);
    return;
  }

  if (Number.isFinite(summon.remaining)) {
    summon.remaining -= world.fixedStep;

    if (summon.remaining <= TIMER_EPSILON) {
      world.despawn(summon.entity);
      return;
    }
  }

  const { profile } = summon;
  const angle = (summon.slot / profile.count) * TWO_PI + Math.PI;
  const targetX = player.entity.x + Math.cos(angle) * profile.followDistance;
  const targetY = player.entity.y + Math.sin(angle) * profile.followDistance;
  const dx = targetX - summon.entity.x;
  const dy = targetY - summon.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance > 2) {
    summon.entity.vx = (dx / distance) * profile.followSpeed;
    summon.entity.vy = (dy / distance) * profile.followSpeed;
  } else {
    summon.entity.vx = 0;
    summon.entity.vy = 0;
  }

  summon.cooldown = Math.max(0, summon.cooldown - world.fixedStep);

  if (summon.cooldown > TIMER_EPSILON) {
    return;
  }

  const target = findNearestEnemy(world, summon.entity.x, summon.entity.y, profile.range);

  if (target === null) {
    return;
  }

  const aimX = target.entity.x - summon.entity.x;
  const aimY = target.entity.y - summon.entity.y;
  const aimDistance = Math.hypot(aimX, aimY);

  if (aimDistance === 0) {
    return;
  }

  const roll = rollDamage(player.stats, world.rng, profile.damageMultiplier);
  const spawnOffset = summon.entity.radius + profile.projectileRadius;

  spawnProjectile(world, {
    x: summon.entity.x + (aimX / aimDistance) * spawnOffset,
    y: summon.entity.y + (aimY / aimDistance) * spawnOffset,
    dirX: aimX / aimDistance,
    dirY: aimY / aimDistance,
    speed: profile.projectileSpeed,
    radius: profile.projectileRadius,
    damage: roll.amount,
    lifetime: profile.projectileLifetime,
    pierce: 0,
    tags: [profile.tag],
    color: profile.color,
  });

  summon.cooldown =
    (profile.fireInterval / Math.max(0.01, player.stats.get('attackSpeed'))) *
    resonanceSummonFireIntervalMultiplier(world.resonance);
}

/** Move every spirit, drop invalid ones and let them fire on cooldown. */
export function updateSummons(world: World): void {
  const player = world.player;

  if (player === null || !player.alive) {
    for (const summon of world.summons) {
      summon.entity.vx = 0;
      summon.entity.vy = 0;
    }

    return;
  }

  for (let index = world.summons.length - 1; index >= 0; index -= 1) {
    const summon = world.summons[index];

    if (!summon.entity.active) {
      world.summons.splice(index, 1);
      continue;
    }

    updateSummon(world, summon, player);

    if (!summon.entity.active) {
      world.summons.splice(index, 1);
    }
  }
}
