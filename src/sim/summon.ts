import type { WeaponId, SummonWeaponDefinition } from '../data/weapons';
import { weaponDefinitions } from '../data/weapons';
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

/** One friendly spirit spawned by the Spirit Summon weapon. */
export interface SummonState {
  readonly entity: Entity;
  readonly weaponId: WeaponId;
  /** Slot drives its position around the player. */
  readonly slot: number;
  cooldown: number;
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

  for (let index = world.summons.length - 1; index >= 0; index -= 1) {
    const summon = world.summons[index];

    if (!summon.entity.active) {
      world.summons.splice(index, 1);
    }
  }

  const owned = world.summons.filter((summon) => summon.weaponId === weaponId);
  const spec = definition.summon;

  for (let slot = 0; slot < spec.count; slot += 1) {
    if (owned.some((summon) => summon.slot === slot)) {
      continue;
    }

    const angle = (slot / spec.count) * TWO_PI + Math.PI;
    const x = player.entity.x + Math.cos(angle) * spec.followDistance;
    const y = player.entity.y + Math.sin(angle) * spec.followDistance;
    const entity = world.spawn('summon', x, y, {
      team: Team.Player,
      hp: 1,
      radius: 8,
    });

    if (entity === null) {
      break;
    }

    world.summons.push({ entity, weaponId, slot, cooldown: 0 });
  }
}

function updateSummon(world: World, summon: SummonState, player: PlayerState): void {
  const weapon = player.weapons.find((equipped) => equipped.id === summon.weaponId);
  const definition = weapon === undefined ? undefined : weaponDefinitions[summon.weaponId];

  if (weapon === undefined || definition === undefined || definition.kind !== 'summon') {
    world.despawn(summon.entity);
    return;
  }

  const spec = definition.summon;
  const angle = (summon.slot / spec.count) * TWO_PI + Math.PI;
  const targetX = player.entity.x + Math.cos(angle) * spec.followDistance;
  const targetY = player.entity.y + Math.sin(angle) * spec.followDistance;
  const dx = targetX - summon.entity.x;
  const dy = targetY - summon.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance > 2) {
    summon.entity.vx = (dx / distance) * spec.followSpeed;
    summon.entity.vy = (dy / distance) * spec.followSpeed;
  } else {
    summon.entity.vx = 0;
    summon.entity.vy = 0;
  }

  summon.cooldown = Math.max(0, summon.cooldown - world.fixedStep);

  if (summon.cooldown > TIMER_EPSILON) {
    return;
  }

  const target = findNearestEnemy(world, summon.entity.x, summon.entity.y, spec.range);

  if (target === null) {
    return;
  }

  const aimX = target.entity.x - summon.entity.x;
  const aimY = target.entity.y - summon.entity.y;
  const aimDistance = Math.hypot(aimX, aimY);

  if (aimDistance === 0) {
    return;
  }

  const roll = rollDamage(player.stats, world.rng, definition.damageMultiplier);
  const spawnOffset = summon.entity.radius + spec.projectileRadius;

  spawnProjectile(world, {
    x: summon.entity.x + (aimX / aimDistance) * spawnOffset,
    y: summon.entity.y + (aimY / aimDistance) * spawnOffset,
    dirX: aimX / aimDistance,
    dirY: aimY / aimDistance,
    speed: spec.projectileSpeed,
    radius: spec.projectileRadius,
    damage: roll.amount,
    lifetime: spec.projectileLifetime,
    pierce: 0,
    tags: [definition.tag],
    color: definition.color,
  });

  summon.cooldown =
    (spec.fireInterval / Math.max(0.01, player.stats.get('attackSpeed'))) *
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
