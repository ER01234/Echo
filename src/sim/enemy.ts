import type { EnemyDefinition, EnemyId } from '../data/enemies';
import { enemyDefinitions, enemyRing } from '../data/enemies';
import { playerConfig } from '../data/player';
import { statusDefinitions } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import { spawnEffect } from './effects';
import type { Entity } from './entity';
import { Team } from './entity';
import { spawnEnemyProjectile } from './enemy-projectile';
import { spawnHazard } from './hazard';
import { spawnShard } from './pickup';
import { damagePlayer } from './player';
import { resonanceBurningDamageMultiplier, resonanceContactDamageMultiplier } from './resonance';
import type { ActiveStatus } from './status';
import type { World } from './world';

/** A telegraphed action currently in progress. */
export type EnemyPhase = 'chase' | 'windup' | 'charge';

export interface EnemyState {
  readonly entity: Entity;
  readonly kind: EnemyId;
  readonly definition: EnemyDefinition;
  /** Chase speed in pixels per second; fixed per spawn from the definition. */
  readonly speed: number;
  /** Active statuses, updated by `updateStatuses` once per fixed step. */
  readonly statuses: ActiveStatus[];
  /** Facing angle in radians, used by the shield and the telegraphs. */
  facing: number;
  /** Seconds before this enemy may start another telegraphed attack. */
  attackCooldownFor: number;
  /** Current action; `windup` and `charge` freeze normal steering. */
  phase: EnemyPhase;
  /** Seconds left in the current wind-up or charge. */
  phaseFor: number;
  /** Full wind-up duration, kept for the renderer's progress bar. */
  windupTotal: number;
  /** Target point snapshotted when the wind-up starts (aim, dash or blink). */
  targetX: number;
  targetY: number;
  /** Locked charge direction, set when a charge wind-up resolves. */
  chargeX: number;
  chargeY: number;
}

const TWO_PI = Math.PI * 2;
const TIMER_EPSILON = 1e-9;

/** Strongest slow wins; statuses without a slow contribute no change. */
function statusSpeedMultiplier(statuses: readonly ActiveStatus[]): number {
  let multiplier = 1;

  for (const status of statuses) {
    const definition = statusDefinitions[status.id];

    if (definition.speedMultiplier < multiplier) {
      multiplier = definition.speedMultiplier;
    }
  }

  return multiplier;
}

/** Fold an angle into [-PI, PI] so shield checks do not depend on turn count. */
function normalizeAngle(angle: number): number {
  const wrapped = angle % TWO_PI;

  if (wrapped > Math.PI) {
    return wrapped - TWO_PI;
  }

  if (wrapped < -Math.PI) {
    return wrapped + TWO_PI;
  }

  return wrapped;
}

function cooldownOf(definition: EnemyDefinition): number {
  const attack = definition.attack;

  if (attack === undefined) {
    return 0;
  }

  return 'cooldown' in attack ? attack.cooldown : 0;
}

function clampToArena(value: number, radius: number, size: number): number {
  return Math.min(size - radius, Math.max(radius, value));
}

/**
 * Spawn one enemy and register it for the per-step AI update.
 * Returns `null` when the entity pool is exhausted.
 */
export function spawnEnemy(world: World, kind: EnemyId, x: number, y: number): EnemyState | null {
  const definition: EnemyDefinition = enemyDefinitions[kind];
  const entity = world.spawn('enemy', x, y, {
    team: Team.Enemy,
    hp: definition.hp,
    radius: definition.radius,
  });

  if (entity === null) {
    return null;
  }

  const initialCooldown = definition.attack
    ? world.rng.range(0, Math.min(1.5, cooldownOf(definition) * 0.5))
    : 0;
  const enemy: EnemyState = {
    entity,
    kind,
    definition,
    speed: definition.speed,
    statuses: [],
    facing: 0,
    attackCooldownFor: initialCooldown,
    phase: 'chase',
    phaseFor: 0,
    windupTotal: 0,
    targetX: 0,
    targetY: 0,
    chargeX: 0,
    chargeY: 0,
  };

  world.enemies.push(enemy);

  return enemy;
}

/**
 * Spawn `count` enemies on a ring just inside the arena border.
 *
 * Angles are evenly spaced with a seeded jitter, so the ring is reproducible
 * from the world seed but does not look like a perfect polygon. Every spawn
 * point lies on the inset arena rectangle, which keeps enemies off-screen when
 * the camera sits in the middle of the arena.
 */
export function spawnEnemyRing(
  world: World,
  kind: EnemyId,
  count: number = enemyRing.count,
): EnemyState[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`spawnEnemyRing needs a positive integer count, got ${count}`);
  }

  const spawned: EnemyState[] = [];
  const centreX = world.arenaWidth / 2;
  const centreY = world.arenaHeight / 2;
  const halfWidth = Math.max(0, world.arenaWidth / 2 - enemyRing.inset);
  const halfHeight = Math.max(0, world.arenaHeight / 2 - enemyRing.inset);
  const angleStep = TWO_PI / count;
  const jitter = angleStep * 0.25;

  for (let i = 0; i < count; i += 1) {
    const angle = i * angleStep + world.rng.range(0, jitter);
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    // Distance from the centre to the inset rectangle along this angle.
    const toVerticalEdge =
      Math.abs(dirX) < 1e-9 ? Number.POSITIVE_INFINITY : halfWidth / Math.abs(dirX);
    const toHorizontalEdge =
      Math.abs(dirY) < 1e-9 ? Number.POSITIVE_INFINITY : halfHeight / Math.abs(dirY);
    const distance = Math.min(toVerticalEdge, toHorizontalEdge);

    const enemy = spawnEnemy(world, kind, centreX + dirX * distance, centreY + dirY * distance);

    if (enemy === null) {
      break;
    }

    spawned.push(enemy);
  }

  return spawned;
}

/** Snapshot the aim point and freeze the enemy for its wind-up. */
function beginWindup(world: World, enemy: EnemyState, dx: number, dy: number): void {
  const attack = enemy.definition.attack;

  if (attack === undefined) {
    return;
  }

  const distance = Math.hypot(dx, dy);
  const dirX = distance > 1e-9 ? dx / distance : 1;
  const dirY = distance > 1e-9 ? dy / distance : 0;
  const player = world.player;

  enemy.facing = Math.atan2(dirY, dirX);
  enemy.phase = 'windup';
  enemy.phaseFor = attack.telegraph;
  enemy.windupTotal = attack.telegraph;
  enemy.entity.vx = 0;
  enemy.entity.vy = 0;

  switch (attack.kind) {
    case 'projectile':
      enemy.targetX = player?.entity.x ?? enemy.entity.x + dirX * attack.range;
      enemy.targetY = player?.entity.y ?? enemy.entity.y + dirY * attack.range;
      break;
    case 'charge':
      // The warning line covers the distance the burst can actually travel.
      enemy.targetX =
        enemy.entity.x + dirX * Math.min(attack.range, attack.speed * attack.duration);
      enemy.targetY =
        enemy.entity.y + dirY * Math.min(attack.range, attack.speed * attack.duration);
      break;
    case 'blink': {
      const baseX = player?.entity.x ?? enemy.entity.x;
      const baseY = player?.entity.y ?? enemy.entity.y;

      enemy.targetX = clampToArena(
        baseX - dirX * attack.distance,
        enemy.entity.radius,
        world.arenaWidth,
      );
      enemy.targetY = clampToArena(
        baseY - dirY * attack.distance,
        enemy.entity.radius,
        world.arenaHeight,
      );
      break;
    }
    case 'explode':
    case 'slam':
      enemy.targetX = enemy.entity.x;
      enemy.targetY = enemy.entity.y;
      break;
    case 'hatch':
      // Eggs have no aim: the wind-up is just the time until the brood wakes.
      enemy.targetX = enemy.entity.x;
      enemy.targetY = enemy.entity.y;
      break;
  }
}

/** Apply the telegraphed action once its wind-up finishes. */
function resolveAttack(world: World, enemy: EnemyState): void {
  const attack = enemy.definition.attack;

  if (attack === undefined || !enemy.entity.active) {
    return;
  }

  const player = world.player;

  if (player === null || !player.alive) {
    enemy.phase = 'chase';
    enemy.phaseFor = 0;
    enemy.windupTotal = 0;
    return;
  }

  switch (attack.kind) {
    case 'projectile': {
      const dx = enemy.targetX - enemy.entity.x;
      const dy = enemy.targetY - enemy.entity.y;
      const length = Math.hypot(dx, dy);
      const dirX = length > TIMER_EPSILON ? dx : Math.cos(enemy.facing);
      const dirY = length > TIMER_EPSILON ? dy : Math.sin(enemy.facing);

      spawnEnemyProjectile(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        dirX,
        dirY,
        speed: attack.speed,
        radius: attack.radius,
        damage: attack.damage,
        lifetime: attack.lifetime,
        color: enemy.definition.color,
      });
      break;
    }
    case 'charge':
      enemy.phase = 'charge';
      enemy.phaseFor = attack.duration;
      enemy.chargeX = Math.cos(enemy.facing);
      enemy.chargeY = Math.sin(enemy.facing);
      enemy.entity.vx = enemy.chargeX * attack.speed;
      enemy.entity.vy = enemy.chargeY * attack.speed;
      enemy.attackCooldownFor = attack.cooldown;
      return;
    case 'explode': {
      const dx = player.entity.x - enemy.entity.x;
      const dy = player.entity.y - enemy.entity.y;
      const reach = attack.radius + player.entity.radius;

      spawnEffect(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        radius: attack.radius,
        color: 'danger',
        duration: 0.35,
      });

      if (dx * dx + dy * dy <= reach * reach) {
        damagePlayer(player, attack.damage);
      }

      // The bomber kills itself; `damageEnemy` drops the shard and emits onKill.
      damageEnemy(world, enemy.entity, enemy.entity.hp);
      return;
    }
    case 'blink': {
      spawnEffect(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        radius: enemy.entity.radius + 10,
        color: 'echo',
        duration: 0.25,
      });

      enemy.entity.x = clampToArena(enemy.targetX, enemy.entity.radius, world.arenaWidth);
      enemy.entity.y = clampToArena(enemy.targetY, enemy.entity.radius, world.arenaHeight);

      spawnEffect(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        radius: enemy.entity.radius + 10,
        color: 'echo',
        duration: 0.25,
      });
      break;
    }
    case 'slam': {
      const dx = player.entity.x - enemy.entity.x;
      const dy = player.entity.y - enemy.entity.y;
      const reach = attack.radius + player.entity.radius;

      spawnEffect(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        radius: attack.radius,
        color: 'danger',
        duration: 0.35,
      });

      if (dx * dx + dy * dy <= reach * reach) {
        damagePlayer(player, attack.damage);
      }
      break;
    }
    case 'hatch': {
      // The egg cracks open and leaves the brood instead of a loot shard, so
      // the hatch itself is a silent despawn rather than a kill.
      const radius = enemy.entity.radius + 6;

      for (let index = 0; index < attack.count; index += 1) {
        const angle = (TWO_PI * index) / Math.max(1, attack.count);

        spawnEnemy(
          world,
          attack.spawn,
          enemy.entity.x + Math.cos(angle) * radius,
          enemy.entity.y + Math.sin(angle) * radius,
        );
      }

      spawnEffect(world, {
        x: enemy.entity.x,
        y: enemy.entity.y,
        radius: enemy.entity.radius + 14,
        color: enemy.definition.color,
        duration: 0.35,
      });

      despawnEnemy(world, enemy);
      return;
    }
  }

  enemy.phase = 'chase';
  enemy.phaseFor = 0;
  enemy.windupTotal = 0;
  enemy.attackCooldownFor = cooldownOf(enemy.definition);
}

/**
 * Steer every enemy and drive its telegraphed attack.
 *
 * Chasers head straight at the player. Skirmishers keep `preferredRange` and
 * strafe. Attackers freeze during a danger-coloured wind-up, then fire, charge,
 * blink, explode or slam. Without a live player nothing moves and no attack
 * resolves, which keeps death screens and bot timeouts stable.
 */
export function updateEnemies(world: World): void {
  const player = world.player;

  if (player === null || !player.alive) {
    for (const enemy of world.enemies) {
      enemy.entity.vx = 0;
      enemy.entity.vy = 0;
    }

    return;
  }

  const target = player.entity;
  const dt = world.fixedStep * world.enemyTimeScale;

  for (const enemy of [...world.enemies]) {
    if (!enemy.entity.active) {
      continue;
    }

    // Bosses steer through `updateBoss`; the generic chase would overwrite it.
    if (world.boss?.enemy === enemy) {
      continue;
    }

    const dx = target.x - enemy.entity.x;
    const dy = target.y - enemy.entity.y;
    const distance = Math.hypot(dx, dy);
    const attack = enemy.definition.attack;

    if (enemy.phase === 'windup') {
      enemy.entity.vx = 0;
      enemy.entity.vy = 0;
      enemy.phaseFor -= dt;

      if (enemy.phaseFor <= TIMER_EPSILON) {
        resolveAttack(world, enemy);
      }

      continue;
    }

    if (enemy.phase === 'charge') {
      const charge = enemy.definition.attack;

      if (charge?.kind !== 'charge') {
        enemy.phase = 'chase';
        enemy.phaseFor = 0;
        enemy.entity.vx = 0;
        enemy.entity.vy = 0;
        continue;
      }

      enemy.phaseFor -= dt;

      if (enemy.phaseFor > TIMER_EPSILON) {
        enemy.entity.vx = enemy.chargeX * charge.speed * world.enemyTimeScale;
        enemy.entity.vy = enemy.chargeY * charge.speed * world.enemyTimeScale;
      } else {
        enemy.phase = 'chase';
        enemy.phaseFor = 0;
        enemy.entity.vx = 0;
        enemy.entity.vy = 0;
      }

      continue;
    }

    if (attack?.kind === 'hatch') {
      // An egg does not chase and does not care where the player is: its
      // wind-up is the incubation timer, so the room gets the brood no matter
      // how far away the fight happens.
      enemy.attackCooldownFor = Math.max(0, enemy.attackCooldownFor - dt);
      enemy.entity.vx = 0;
      enemy.entity.vy = 0;

      if (enemy.attackCooldownFor <= TIMER_EPSILON) {
        beginWindup(world, enemy, dx, dy);
      }

      continue;
    }

    if (distance === 0) {
      enemy.entity.vx = 0;
      enemy.entity.vy = 0;
      continue;
    }

    enemy.attackCooldownFor = Math.max(0, enemy.attackCooldownFor - dt);
    enemy.facing = Math.atan2(dy, dx);

    if (
      attack !== undefined &&
      enemy.attackCooldownFor <= TIMER_EPSILON &&
      distance <= attack.range
    ) {
      beginWindup(world, enemy, dx, dy);
      continue;
    }

    const dirX = dx / distance;
    const dirY = dy / distance;
    const preferredRange = enemy.definition.preferredRange;
    let moveX = dirX;
    let moveY = dirY;
    let speed = enemy.speed;

    if (attack?.kind === 'projectile' && preferredRange !== undefined) {
      if (distance < preferredRange - 60) {
        moveX = -dirX;
        moveY = -dirY;
      } else if (distance <= preferredRange + 60) {
        const strafeSign = enemy.entity.id % 2 === 0 ? 1 : -1;

        moveX = -dirY * strafeSign;
        moveY = dirX * strafeSign;
        speed *= 0.45;
      }
    }

    speed *= statusSpeedMultiplier(enemy.statuses) * world.enemyTimeScale;
    enemy.entity.vx = moveX * speed;
    enemy.entity.vy = moveY * speed;
  }
}

/**
 * Apply contact damage from any enemy overlapping the player.
 *
 * A hit starts the player's contact invulnerability window, so a whole crowd
 * cannot drain the health bar in one step: only the first touching enemy in
 * list order deals damage. Enemies killed by projectiles earlier in the same
 * step are already inactive and cannot hit.
 */
export function updateEnemyContacts(world: World): void {
  const player = world.player;

  if (player === null || !player.alive || player.invulnerableFor > 0) {
    return;
  }

  const playerX = player.entity.x;
  const playerY = player.entity.y;

  for (const enemy of world.enemies) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = enemy.entity.x - playerX;
    const dy = enemy.entity.y - playerY;
    const reach = player.entity.radius + enemy.entity.radius;

    if (dx * dx + dy * dy > reach * reach) {
      continue;
    }

    const dealt = damagePlayer(
      player,
      enemy.definition.contactDamage * resonanceContactDamageMultiplier(world.resonance),
    );

    if (dealt > 0) {
      player.invulnerableFor = Math.max(
        player.invulnerableFor,
        playerConfig.contactInvulnerability,
      );
      return;
    }
  }
}

export interface DamageEnemyOptions {
  /** Entity that dealt the damage, if any; copied into the kill event. */
  readonly sourceId?: number | null;
  /** Tags of the damage source, copied into the kill event. */
  readonly tags?: readonly ContentTag[];
  /** Origin of the hit, used for the shield's frontal check. */
  readonly sourceX?: number;
  readonly sourceY?: number;
  /**
   * Whether the renderer may show a floating damage number (default true).
   * Status damage-over-time passes false so ticks do not fill the screen.
   */
  readonly showNumber?: boolean;
}

/**
 * Apply damage to an enemy entity.
 *
 * Returns the damage actually taken (0 when the target is dead or not an enemy
 * of this world). A lethal hit despawns the enemy, drops one shard and emits
 * `onKill` with a primitive snapshot, so triggers never touch a recycled body.
 *
 * A shieldbearer reduces damage whose origin lies in its facing hemisphere.
 * Damage-over-time and area blasts pass no source point and always land fully.
 */
export function damageEnemy(
  world: World,
  entity: Entity,
  amount: number,
  options: DamageEnemyOptions = {},
): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`damageEnemy needs a finite non-negative amount, got ${amount}`);
  }

  if (!entity.active) {
    return 0;
  }

  const enemy = world.enemies.find((candidate) => candidate.entity === entity);

  if (enemy === undefined) {
    return 0;
  }

  let applied = amount;
  const reduction = enemy.definition.shieldReduction;

  if (reduction !== undefined && options.sourceX !== undefined && options.sourceY !== undefined) {
    const incoming = Math.atan2(options.sourceY - entity.y, options.sourceX - entity.x);
    const delta = Math.abs(normalizeAngle(incoming - enemy.facing));

    if (delta <= Math.PI / 2) {
      applied = amount * (1 - reduction);
    }
  }

  // Fire resonance: burning targets take extra damage from every source,
  // including damage-over-time ticks that also come through this function.
  const burning = enemy.statuses.some((status) => status.id === 'burning' && status.remaining > 0);

  if (burning) {
    applied *= resonanceBurningDamageMultiplier(world.resonance);
  }

  const before = entity.hp;
  const after = Math.max(0, before - applied);
  const taken = before - after;
  const showNumber = options.showNumber !== false;

  entity.hp = after;

  if (after > 0 && taken > 0) {
    world.recordEvent({ type: 'hit', x: entity.x, y: entity.y, amount: taken, showNumber });
  }

  if (after === 0 && before > 0) {
    const { x, y } = entity;
    const enemyId = entity.id;
    const kind = enemy.kind;
    const role = enemy.definition.role;
    const statuses = enemy.statuses.map((status) => status.id);
    const deathHazard = enemy.definition.deathHazard;
    const deathSpawn = enemy.definition.deathSpawn;
    const bodyRadius = entity.radius;

    despawnEnemy(world, enemy);

    // The boss controller must not keep pointing at a recycled pool slot.
    if (world.boss?.enemy === enemy) {
      world.boss = null;
    }

    world.recordEvent({ type: 'kill', role, x, y, amount: taken, showNumber });

    if (deathHazard !== undefined) {
      spawnHazard(world, x, y, deathHazard);
    }

    if (deathSpawn !== undefined) {
      const offset = bodyRadius + 8;

      for (let index = 0; index < deathSpawn.count; index += 1) {
        const angle = (TWO_PI * index) / Math.max(1, deathSpawn.count);

        spawnEnemy(
          world,
          deathSpawn.kind,
          x + Math.cos(angle) * offset,
          y + Math.sin(angle) * offset,
        );
      }
    }

    spawnShard(world, x, y);
    world.emit({
      type: 'onKill',
      enemyId,
      kind,
      amount: before - after,
      tags: options.tags ?? [],
      sourceId: options.sourceId ?? null,
      statuses,
      x,
      y,
    });
  }

  return before - after;
}

/** Remove an enemy from the world and from the chase list. */
export function despawnEnemy(world: World, enemy: EnemyState): boolean {
  if (!world.despawn(enemy.entity)) {
    return false;
  }

  const index = world.enemies.indexOf(enemy);

  if (index >= 0) {
    world.enemies.splice(index, 1);
  }

  return true;
}
