import type { EnemyId } from '../data/enemies';
import { enemyDefinitions, enemyRing } from '../data/enemies';
import { playerConfig } from '../data/player';
import { statusDefinitions } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import type { Entity } from './entity';
import { Team } from './entity';
import { spawnShard } from './pickup';
import { damagePlayer } from './player';
import type { ActiveStatus } from './status';
import type { World } from './world';

export interface EnemyState {
  readonly entity: Entity;
  readonly kind: EnemyId;
  /** Chase speed in pixels per second; fixed per spawn from the definition. */
  readonly speed: number;
  /** Active statuses, updated by `updateStatuses` once per fixed step. */
  readonly statuses: ActiveStatus[];
}

const TWO_PI = Math.PI * 2;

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

/**
 * Spawn one enemy and register it for the per-step chase update.
 * Returns `null` when the entity pool is exhausted.
 */
export function spawnEnemy(world: World, kind: EnemyId, x: number, y: number): EnemyState | null {
  const definition = enemyDefinitions[kind];
  const entity = world.spawn('enemy', x, y, {
    team: Team.Enemy,
    hp: definition.hp,
    radius: definition.radius,
  });

  if (entity === null) {
    return null;
  }

  const enemy: EnemyState = { entity, kind, speed: definition.speed, statuses: [] };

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

/**
 * Steer every enemy straight at the player, normalised to its chase speed.
 *
 * This is intentionally simple for task 1.4; separation, attack patterns and
 * telegraphs come with the biome content (2.7). Without a live player the
 * enemies stand still instead of drifting.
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

  for (const enemy of world.enemies) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = target.x - enemy.entity.x;
    const dy = target.y - enemy.entity.y;
    const distance = Math.hypot(dx, dy);

    if (distance === 0) {
      enemy.entity.vx = 0;
      enemy.entity.vy = 0;
      continue;
    }

    const speed = enemy.speed * statusSpeedMultiplier(enemy.statuses);

    enemy.entity.vx = (dx / distance) * speed;
    enemy.entity.vy = (dy / distance) * speed;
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

    const dealt = damagePlayer(player, enemyDefinitions[enemy.kind].contactDamage);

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
}

/**
 * Apply damage to an enemy entity.
 *
 * Returns the damage actually taken (0 when the target is dead or not an enemy
 * of this world). A lethal hit despawns the enemy, drops one shard and emits
 * `onKill` with a primitive snapshot, so triggers never touch a recycled body.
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

  const before = entity.hp;
  const after = Math.max(0, before - amount);

  entity.hp = after;

  if (after === 0 && before > 0) {
    const { x, y } = entity;
    const enemyId = entity.id;
    const kind = enemy.kind;
    const statuses = enemy.statuses.map((status) => status.id);

    despawnEnemy(world, enemy);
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
