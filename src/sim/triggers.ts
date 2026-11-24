import type { EnemyId } from '../data/enemies';
import type { StatusId } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import { damageEnemy } from './enemy';
import { damagePlayer } from './player';
import { spawnPuddle } from './puddle';
import { applyStatus } from './status';
import type { World } from './world';

/** Event vocabulary used by tag synergies (docs/03, Effect/Trigger system). */
export const triggerEventTypes = ['onHit', 'onKill', 'onStatus', 'onDash'] as const;

export type TriggerEventType = (typeof triggerEventTypes)[number];

/**
 * A weapon or upgrade hit an enemy.
 *
 * Payloads are primitive snapshots rather than entity references: a lethal hit
 * despawns and recycles the body before handlers run, and triggers must never
 * hold a stale pooled entity. Coordinates are the target position at hit time.
 */
export interface HitEvent {
  readonly type: 'onHit';
  readonly sourceId: number;
  readonly targetId: number;
  readonly amount: number;
  readonly tags: readonly ContentTag[];
  readonly x: number;
  readonly y: number;
}

/** An enemy died. Emitted after despawn, so look it up only through the payload. */
export interface KillEvent {
  readonly type: 'onKill';
  readonly enemyId: number;
  readonly kind: EnemyId;
  readonly amount: number;
  readonly tags: readonly ContentTag[];
  readonly sourceId: number | null;
  /** Statuses the enemy had at the moment of death. */
  readonly statuses: readonly StatusId[];
  readonly x: number;
  readonly y: number;
}

/**
 * A status was applied to a target.
 *
 * Statuses themselves arrive in task 2.4; the event and its subscriptions are
 * ready now, and 2.4 will emit it from the status system.
 */
export interface StatusEvent {
  readonly type: 'onStatus';
  readonly targetId: number;
  /** Status id from the status vocabulary in task 2.4. */
  readonly status: StatusId;
  readonly tags: readonly ContentTag[];
  readonly sourceId: number | null;
  readonly x: number;
  readonly y: number;
}

/** The player started a dash. */
export interface DashEvent {
  readonly type: 'onDash';
  readonly playerId: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly tags: readonly ContentTag[];
}

export type TriggerEvent = HitEvent | KillEvent | StatusEvent | DashEvent;

/**
 * Effect vocabulary for task 2.6 synergies.
 *
 * Damage goes through the normal enemy/player functions, so lethal trigger
 * damage still emits `onKill`. Area actions use the default world RNG-free
 * damage path; they do not add another randomness layer.
 */
export type TriggerAction =
  | { readonly kind: 'damage'; readonly targetId: number; readonly amount: number }
  | { readonly kind: 'heal'; readonly targetId: number; readonly amount: number }
  | {
      readonly kind: 'applyStatus';
      readonly targetId: number;
      readonly status: StatusId;
      readonly tags: readonly ContentTag[];
    }
  | {
      readonly kind: 'areaDamage';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly amount: number;
      readonly tags: readonly ContentTag[];
    }
  | {
      readonly kind: 'areaStatus';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly status: StatusId;
      readonly tags: readonly ContentTag[];
    }
  | {
      readonly kind: 'spawnPuddle';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly duration: number;
      readonly tickInterval: number;
      readonly status: StatusId;
      readonly tags: readonly ContentTag[];
    };

export type TriggerHandler = (event: TriggerEvent, world: World) => readonly TriggerAction[];

export interface TriggerSubscribeOptions {
  /** Fire only when the event carries this tag. */
  readonly tag?: ContentTag;
}

interface TriggerSubscription {
  readonly event: TriggerEventType;
  readonly tag?: ContentTag;
  readonly handler: TriggerHandler;
}

function checkAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`Trigger action needs finite non-negative amount, got ${amount}`);
  }
}

function checkRadius(radius: number): void {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error(`Trigger area needs a finite positive radius, got ${radius}`);
  }
}

function applyTriggerAction(world: World, action: TriggerAction): void {
  switch (action.kind) {
    case 'damage': {
      checkAmount(action.amount);
      const entity = world.getEntity(action.targetId);

      if (entity === undefined || !entity.active) {
        return;
      }

      if (entity.kind === 'enemy') {
        damageEnemy(world, entity, action.amount);
        return;
      }

      const player = world.player;

      if (player !== null && player.entity === entity) {
        damagePlayer(player, action.amount);
      }

      return;
    }
    case 'heal': {
      checkAmount(action.amount);
      const entity = world.getEntity(action.targetId);

      if (entity !== undefined && entity.active) {
        entity.hp = Math.min(entity.maxHp, entity.hp + action.amount);
      }

      return;
    }
    case 'applyStatus': {
      const enemy = world.enemies.find(
        (candidate) => candidate.entity.active && candidate.entity.id === action.targetId,
      );

      if (enemy !== undefined) {
        applyStatus(world, enemy, action.status, { tags: action.tags });
      }

      return;
    }
    case 'areaDamage': {
      checkAmount(action.amount);
      checkRadius(action.radius);

      for (const enemy of [...world.enemies]) {
        if (!enemy.entity.active) {
          continue;
        }

        const dx = enemy.entity.x - action.x;
        const dy = enemy.entity.y - action.y;

        if (dx * dx + dy * dy <= action.radius * action.radius) {
          damageEnemy(world, enemy.entity, action.amount, { tags: action.tags });
        }
      }

      return;
    }
    case 'areaStatus': {
      checkRadius(action.radius);

      for (const enemy of [...world.enemies]) {
        if (!enemy.entity.active) {
          continue;
        }

        const dx = enemy.entity.x - action.x;
        const dy = enemy.entity.y - action.y;

        if (dx * dx + dy * dy <= action.radius * action.radius) {
          applyStatus(world, enemy, action.status, { tags: action.tags });
        }
      }

      return;
    }
    case 'spawnPuddle': {
      checkRadius(action.radius);

      if (!(action.duration > 0) || !(action.tickInterval > 0)) {
        throw new Error('Trigger puddle needs positive duration and tick interval');
      }

      spawnPuddle(
        world,
        action.x,
        action.y,
        {
          radius: action.radius,
          duration: action.duration,
          tickInterval: action.tickInterval,
          status: action.status,
        },
        action.tags,
      );
    }
  }
}

/**
 * Per-world trigger registry.
 *
 * Handlers run in subscription order for a matching event. Actions are applied
 * immediately, which keeps the simulation synchronous and deterministic; lethal
 * damage from an action can recursively emit `onKill`, so content must avoid
 * unbounded loops (for example, an on-kill effect that kills forever).
 */
export class TriggerSystem {
  private readonly subscriptions: TriggerSubscription[] = [];

  /** Register a handler. Returns an idempotent unsubscribe function. */
  subscribe(
    event: TriggerEventType,
    handler: TriggerHandler,
    options: TriggerSubscribeOptions = {},
  ): () => void {
    const subscription: TriggerSubscription = {
      event,
      tag: options.tag,
      handler,
    };

    this.subscriptions.push(subscription);

    return () => {
      const index = this.subscriptions.indexOf(subscription);

      if (index >= 0) {
        this.subscriptions.splice(index, 1);
      }
    };
  }

  /** Dispatch one event and apply every action returned by its handlers. */
  emit(world: World, event: TriggerEvent): void {
    const subscriptions = [...this.subscriptions];

    for (const subscription of subscriptions) {
      if (subscription.event !== event.type) {
        continue;
      }

      if (subscription.tag !== undefined && !event.tags.includes(subscription.tag)) {
        continue;
      }

      const actions = subscription.handler(event, world);

      for (const action of actions) {
        applyTriggerAction(world, action);
      }
    }
  }

  get size(): number {
    return this.subscriptions.length;
  }

  clear(): void {
    this.subscriptions.length = 0;
  }
}
