import { characterBaseStats } from '../data/characters';
import { echoCombatConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import type { StatModifier } from '../data/stats';
import { upgradeDefinitions, upgradeModifiers } from '../data/upgrades';
import type { UpgradeDefinition } from '../data/upgrades';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponDefinition, WeaponId } from '../data/weapons';
import { rollDamage } from './damage';
import type { EnemyState } from './enemy';
import { damageEnemy } from './enemy';
import type { Entity } from './entity';
import { Team } from './entity';
import type { PlayerState } from './player';
import { spawnProjectile } from './projectile';
import { StatBlock } from './stat-block';
import { orbitBladePositions } from './weapon';
import type { EquippedWeapon } from './weapon-state';
import { createWeaponState } from './weapon-state';
import type { World } from './world';

const TWO_PI = Math.PI * 2;
const TIMER_EPSILON = 1e-9;

/**
 * The Echo ally in combat (task 3.4).
 *
 * docs/02 section 6: the Echo is a ghost of a finished run. It follows the
 * player, is invulnerable, attacks with its own snapshot weapons and its power
 * grows with the depth the snapshot reached. The state lives in the sim so the
 * behaviour is deterministic and testable without Phaser.
 */
export interface EchoState {
  readonly entity: Entity;
  readonly snapshot: EchoSnapshot;
  /** Opening stats rebuilt from the snapshot's upgrades. */
  readonly stats: StatBlock;
  /** Weapons copied from the snapshot, with their own cooldowns. */
  readonly weapons: EquippedWeapon[];
  /** Damage multiplier from the snapshot depth (docs/02 section 6). */
  readonly power: number;
}

/**
 * Echo power for a snapshot depth.
 *
 * `0.4 + 0.1 * depthIndex`, capped at 1.2 per docs/02 section 6. Hostile or
 * missing depths fall back to the base value instead of throwing: a save is
 * never allowed to break a run.
 */
export function echoPower(depthReached: number): number {
  if (!Number.isFinite(depthReached)) {
    return echoCombatConfig.powerBase;
  }

  const depth = Math.max(0, Math.floor(depthReached));

  return Math.min(
    echoCombatConfig.maxPower,
    echoCombatConfig.powerBase + echoCombatConfig.powerPerDepth * depth,
  );
}

function isKnownWeaponId(value: string): value is WeaponId {
  return Object.hasOwn(weaponDefinitions, value);
}

function knownUpgrade(id: string): UpgradeDefinition | undefined {
  return Object.hasOwn(upgradeDefinitions, id)
    ? upgradeDefinitions[id as keyof typeof upgradeDefinitions]
    : undefined;
}

function createEchoStats(snapshot: EchoSnapshot): StatBlock {
  const stats = new StatBlock(characterBaseStats(snapshot.character));

  for (const id of snapshot.upgrades) {
    const upgrade = knownUpgrade(id);

    if (upgrade !== undefined) {
      stats.addModifiers(upgradeModifiers(upgrade));
    }
  }

  return stats;
}

function createEchoWeapons(snapshot: EchoSnapshot): EquippedWeapon[] {
  return snapshot.weapons.filter(isKnownWeaponId).map(createWeaponState);
}

/**
 * Extra tuning supplied by the meta tree (task 3.7).
 *
 * The snapshot alone defines the Echo; these options let permanent upgrades
 * raise its power or add stats without changing what the run recorded.
 */
export interface EchoSpawnOptions {
  /** Added to the depth power, still capped at `echoCombatConfig.maxPower`. */
  readonly powerBonus?: number;
  /** Applied after the snapshot's passives, e.g. meta-node modifiers. */
  readonly statModifiers?: readonly StatModifier[];
}

/**
 * Spawn the Echo next to the player and attach it to the world.
 *
 * Returns null when the entity pool is exhausted. The ghost reuses the body
 * kind `echo` so enemies and their projectiles keep ignoring it.
 */
export function spawnEcho(
  world: World,
  snapshot: EchoSnapshot,
  options: EchoSpawnOptions = {},
): EchoState | null {
  const player = world.player;
  const x =
    player === null ? world.arenaWidth / 2 : player.entity.x - echoCombatConfig.followDistance;
  const y = player === null ? world.arenaHeight / 2 : player.entity.y;
  const entity = world.spawn('echo', x, y, {
    team: Team.Player,
    hp: 1,
    radius: echoCombatConfig.radius,
  });

  if (entity === null) {
    return null;
  }

  const stats = createEchoStats(snapshot);

  stats.addModifiers(options.statModifiers ?? []);

  const powerBonus = Number.isFinite(options.powerBonus) ? Math.max(0, options.powerBonus ?? 0) : 0;
  const echo: EchoState = {
    entity,
    snapshot,
    stats,
    weapons: createEchoWeapons(snapshot),
    power: Math.min(echoCombatConfig.maxPower, echoPower(snapshot.depthReached) + powerBonus),
  };

  world.echo = echo;

  return echo;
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

function decay(timer: number, dt: number): number {
  const next = timer - dt;

  return next <= TIMER_EPSILON ? 0 : next;
}

function updateEchoProjectile(world: World, echo: EchoState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];

  if (definition.kind !== 'projectile' || weapon.cooldown > 0) {
    return;
  }

  const target = findNearestEnemy(world, echo.entity.x, echo.entity.y, definition.aimRange);

  if (target === null) {
    return;
  }

  const dx = target.entity.x - echo.entity.x;
  const dy = target.entity.y - echo.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return;
  }

  const roll = rollDamage(echo.stats, world.rng, definition.damageMultiplier * echo.power);
  const spawnOffset = echo.entity.radius + definition.projectileRadius;
  const projectile = spawnProjectile(world, {
    x: echo.entity.x + (dx / distance) * spawnOffset,
    y: echo.entity.y + (dy / distance) * spawnOffset,
    dirX: dx / distance,
    dirY: dy / distance,
    speed: definition.projectileSpeed,
    radius: definition.projectileRadius,
    damage: roll.amount,
    lifetime: definition.projectileLifetime,
    pierce: echo.stats.get('pierce'),
    tags: [definition.tag],
    color: definition.color,
    onHitStatus: definition.onHitStatus,
    explosion: definition.explosion,
    puddle: definition.puddle,
  });

  if (projectile !== null) {
    weapon.cooldown = definition.cooldownMultiplier / Math.max(0.01, echo.stats.get('attackSpeed'));
  }
}

function updateEchoOrbit(world: World, echo: EchoState, weapon: EquippedWeapon): void {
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
    echo.entity.x,
    echo.entity.y,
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

  const roll = rollDamage(echo.stats, world.rng, definition.damageMultiplier * echo.power);

  for (const target of targets) {
    const targetId = target.entity.id;
    const targetX = target.entity.x;
    const targetY = target.entity.y;
    const dealt = damageEnemy(world, target.entity, roll.amount, { tags: [definition.tag] });

    if (dealt > 0) {
      world.emit({
        type: 'onHit',
        sourceId: echo.entity.id,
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

function updateEchoSummon(world: World, echo: EchoState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];

  if (definition.kind !== 'summon') {
    return;
  }

  if (weapon.cooldown > 0) {
    return;
  }

  const spec = definition.summon;
  const target = findNearestEnemy(world, echo.entity.x, echo.entity.y, spec.range);

  if (target === null) {
    return;
  }

  const dx = target.entity.x - echo.entity.x;
  const dy = target.entity.y - echo.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return;
  }

  const roll = rollDamage(echo.stats, world.rng, definition.damageMultiplier * echo.power);
  const spawnOffset = echo.entity.radius + spec.projectileRadius;
  const projectile = spawnProjectile(world, {
    x: echo.entity.x + (dx / distance) * spawnOffset,
    y: echo.entity.y + (dy / distance) * spawnOffset,
    dirX: dx / distance,
    dirY: dy / distance,
    speed: spec.projectileSpeed,
    radius: spec.projectileRadius,
    damage: roll.amount,
    lifetime: spec.projectileLifetime,
    pierce: 0,
    tags: [definition.tag],
    color: definition.color,
  });

  if (projectile !== null) {
    weapon.cooldown = spec.fireInterval / Math.max(0.01, echo.stats.get('attackSpeed'));
  }
}

function updateEchoFollow(world: World, echo: EchoState, player: PlayerState): void {
  const entity = echo.entity;
  const playerEntity = player.entity;
  const facingLength = Math.hypot(player.facingX, player.facingY);
  const backX = facingLength === 0 ? -1 : -player.facingX / facingLength;
  const backY = facingLength === 0 ? 0 : -player.facingY / facingLength;
  const targetX = playerEntity.x + backX * echoCombatConfig.followDistance;
  const targetY = playerEntity.y + backY * echoCombatConfig.followDistance;
  const dx = targetX - entity.x;
  const dy = targetY - entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance <= echoCombatConfig.arriveDistance) {
    entity.vx = 0;
    entity.vy = 0;
    return;
  }

  // Cap the speed at "exactly reach the point this step" so the ghost never
  // overshoots and oscillates around its follow position.
  const speed = Math.min(echoCombatConfig.followSpeed, distance / world.fixedStep);

  entity.vx = (dx / distance) * speed;
  entity.vy = (dy / distance) * speed;
}

/**
 * Simple bolt for snapshots with chain/trail/aura weapons.
 *
 * Those behaviours are player-only, but the Echo must still contribute: it
 * fires a plain projectile in the weapon colour so any build keeps working.
 */
function updateEchoFallback(world: World, echo: EchoState, weapon: EquippedWeapon): void {
  const definition: WeaponDefinition = weaponDefinitions[weapon.id];
  const fallback = echoCombatConfig.fallbackProjectile;

  if (weapon.cooldown > 0) {
    return;
  }

  const target = findNearestEnemy(world, echo.entity.x, echo.entity.y, definition.aimRange);

  if (target === null) {
    return;
  }

  const dx = target.entity.x - echo.entity.x;
  const dy = target.entity.y - echo.entity.y;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return;
  }

  const roll = rollDamage(echo.stats, world.rng, definition.damageMultiplier * echo.power);
  const spawnOffset = echo.entity.radius + fallback.radius;
  const projectile = spawnProjectile(world, {
    x: echo.entity.x + (dx / distance) * spawnOffset,
    y: echo.entity.y + (dy / distance) * spawnOffset,
    dirX: dx / distance,
    dirY: dy / distance,
    speed: fallback.speed,
    radius: fallback.radius,
    damage: roll.amount,
    lifetime: fallback.lifetime,
    pierce: echo.stats.get('pierce'),
    tags: [definition.tag],
    color: definition.color,
  });

  if (projectile !== null) {
    weapon.cooldown = fallback.cooldown / Math.max(0.01, echo.stats.get('attackSpeed'));
  }
}

/**
 * Advance the Echo by one fixed step.
 *
 * The ghost follows the player, is inert without a living player and fires each
 * snapshot weapon according to its own cooldown. Its body kind `echo` keeps
 * enemies, contacts and enemy projectiles away from it.
 */
export function updateEcho(world: World): void {
  const echo = world.echo;

  if (echo === null) {
    return;
  }

  if (!echo.entity.active) {
    world.echo = null;
    return;
  }

  const player = world.player;

  if (player === null || !player.alive) {
    echo.entity.vx = 0;
    echo.entity.vy = 0;
    return;
  }

  updateEchoFollow(world, echo, player);

  for (const weapon of echo.weapons) {
    weapon.cooldown = decay(weapon.cooldown, world.fixedStep);

    const definition: WeaponDefinition = weaponDefinitions[weapon.id];

    switch (definition.kind) {
      case 'projectile':
        updateEchoProjectile(world, echo, weapon);
        break;
      case 'orbit':
        updateEchoOrbit(world, echo, weapon);
        break;
      case 'summon':
        updateEchoSummon(world, echo, weapon);
        break;
      case 'chain':
      case 'trail':
      case 'aura':
        updateEchoFallback(world, echo, weapon);
        break;
    }
  }
}
