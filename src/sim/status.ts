import type { StatusId } from '../data/statuses';
import { statusDefinitions, statusVisualOrder } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import type { EnemyState } from './enemy';
import { damageEnemy } from './enemy';
import { resonancePoisonExtraStacks, resonanceShockExtraTargets } from './resonance';
import type { World } from './world';

/** Below this a timer counts as elapsed; kills float residue after many steps. */
const TIMER_EPSILON = 1e-9;

/** One status currently attached to an enemy. */
export interface ActiveStatus {
  readonly id: StatusId;
  /** Poison stacks up to its definition limit; other statuses stay at 1. */
  stacks: number;
  /** Seconds left before the status expires. */
  remaining: number;
  /** Seconds until the next damage tick; unused when the status has no ticks. */
  tickTimer: number;
}

export interface ApplyStatusOptions {
  readonly sourceId?: number | null;
  /** Tags of the source, copied into the `onStatus` event. */
  readonly tags?: readonly ContentTag[];
}

/** Everything a hit needs to apply a weapon status, including a dead target. */
export interface StatusOnHit {
  readonly targetId: number;
  readonly statusId: StatusId;
  readonly x: number;
  readonly y: number;
  readonly sourceId: number | null;
  readonly tags: readonly ContentTag[];
}

function isEnemyAlive(world: World, enemy: EnemyState): boolean {
  return enemy.entity.active && world.enemies.includes(enemy);
}

function addOrRefreshStatus(
  world: World,
  enemy: EnemyState,
  statusId: StatusId,
  options: ApplyStatusOptions,
): ActiveStatus {
  const definition = statusDefinitions[statusId];
  const sourceTags = options.tags ?? [];
  const sourceId = options.sourceId ?? null;
  const existing = enemy.statuses.find((status) => status.id === statusId);
  const extraStacks = statusId === 'poison' ? resonancePoisonExtraStacks(world.resonance) : 0;
  let active: ActiveStatus;

  if (existing !== undefined) {
    existing.stacks = Math.min(definition.maxStacks, existing.stacks + 1 + extraStacks);
    existing.remaining = definition.duration;
    active = existing;
  } else {
    active = {
      id: statusId,
      stacks: Math.min(definition.maxStacks, 1 + extraStacks),
      remaining: definition.duration,
      tickTimer: definition.tickInterval,
    };
    enemy.statuses.push(active);
  }

  world.emit({
    type: 'onStatus',
    targetId: enemy.entity.id,
    status: statusId,
    tags: sourceTags,
    sourceId,
    x: enemy.entity.x,
    y: enemy.entity.y,
  });

  return active;
}

/**
 * Damage and mark nearby enemies with Shock.
 *
 * The primary target is excluded (it is either being marked separately or is
 * already dead). Chain victims that survive get a short Shock status for the
 * indicator; chain damage itself never starts another chain, so a dense crowd
 * cannot recurse forever.
 */
function chainShock(
  world: World,
  originX: number,
  originY: number,
  excludedId: number,
  options: ApplyStatusOptions,
): void {
  const definition = statusDefinitions.shock;
  const chainTags: readonly ContentTag[] = definition.tag ? [definition.tag] : [];
  const sourceId = options.sourceId ?? null;
  const targets = world.enemies
    .filter((enemy) => enemy.entity.active && enemy.entity.id !== excludedId)
    .map((enemy) => ({
      enemy,
      distance: Math.hypot(enemy.entity.x - originX, enemy.entity.y - originY),
    }))
    .filter((target) => target.distance <= definition.chainRadius)
    .sort(
      (left, right) =>
        left.distance - right.distance || left.enemy.entity.id - right.enemy.entity.id,
    )
    .slice(0, definition.maxChainTargets + resonanceShockExtraTargets(world.resonance));

  for (const { enemy } of targets) {
    damageEnemy(world, enemy.entity, definition.chainDamage, { sourceId, tags: chainTags });

    if (isEnemyAlive(world, enemy)) {
      addOrRefreshStatus(world, enemy, 'shock', { sourceId, tags: chainTags });
    }
  }
}

/**
 * Apply or refresh one status on a live enemy.
 *
 * Returns false when the enemy is no longer part of the world. A fresh Shock
 * also chains to nearby enemies; refreshing Shock only extends the indicator.
 */
export function applyStatus(
  world: World,
  enemy: EnemyState,
  statusId: StatusId,
  options: ApplyStatusOptions = {},
): boolean {
  if (!isEnemyAlive(world, enemy)) {
    return false;
  }

  const definition = statusDefinitions[statusId];
  const wasActive = enemy.statuses.some((status) => status.id === statusId);
  const originX = enemy.entity.x;
  const originY = enemy.entity.y;
  const enemyId = enemy.entity.id;

  addOrRefreshStatus(world, enemy, statusId, options);

  if (!wasActive && definition.chainDamage > 0) {
    chainShock(world, originX, originY, enemyId, options);
  }

  return true;
}

/**
 * Apply a weapon's on-hit status, including the case where the hit killed the
 * primary target: the Shock chain still starts from the recorded hit position.
 */
export function applyStatusOnHit(world: World, hit: StatusOnHit): void {
  const target = world.enemies.find(
    (enemy) => enemy.entity.active && enemy.entity.id === hit.targetId,
  );

  if (target !== undefined) {
    applyStatus(world, target, hit.statusId, { sourceId: hit.sourceId, tags: hit.tags });
    return;
  }

  const definition = statusDefinitions[hit.statusId];

  if (definition.chainDamage > 0) {
    chainShock(world, hit.x, hit.y, hit.targetId, {
      sourceId: hit.sourceId,
      tags: hit.tags,
    });
  }
}

/**
 * Advance every status by one fixed step.
 *
 * Damage-over-time is applied per stack and can kill, which despawns the enemy
 * and drops a shard through `damageEnemy`. The snapshot copy protects the loop
 * from list mutations caused by those kills.
 */
export function updateStatuses(world: World): void {
  const dt = world.fixedStep;

  for (const enemy of [...world.enemies]) {
    if (!enemy.entity.active) {
      continue;
    }

    for (let index = enemy.statuses.length - 1; index >= 0; index -= 1) {
      const status = enemy.statuses[index];
      const definition = statusDefinitions[status.id];

      status.remaining -= dt;

      if (definition.tickInterval > 0 && definition.tickDamage > 0) {
        status.tickTimer -= dt;

        while (status.tickTimer <= TIMER_EPSILON) {
          status.tickTimer += definition.tickInterval;
          const damage = definition.tickDamage * status.stacks;
          const tags: readonly ContentTag[] = definition.tag ? [definition.tag] : [];

          damageEnemy(world, enemy.entity, damage, { tags, showNumber: false });

          if (!isEnemyAlive(world, enemy)) {
            break;
          }
        }
      }

      if (!isEnemyAlive(world, enemy)) {
        break;
      }

      if (status.remaining <= TIMER_EPSILON) {
        enemy.statuses.splice(index, 1);
      }
    }
  }
}

/** The status whose ring should be drawn, by the fixed visual priority. */
export function dominantStatus(statuses: readonly ActiveStatus[]): StatusId | null {
  for (const statusId of statusVisualOrder) {
    if (statuses.some((status) => status.id === statusId && status.remaining > 0)) {
      return statusId;
    }
  }

  return null;
}
