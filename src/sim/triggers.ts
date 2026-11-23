import type { EnemyId } from '../data/enemies';
import type { StatusId } from '../data/statuses';
import type { ContentTag } from '../data/tags';
import { damageEnemy } from './enemy';
import { damagePlayer } from './player';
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
 * A minimal effect vocabulary for task 2.3.
 *
 * Synergy content in task 2.6 will extend this union (statuses, explosions,
 * summons). Damage goes through the normal enemy/player damage functions, so
 * lethal trigger damage still emits `onKill`.
 */
export type TriggerAction =
  | { readonly kind: 'damage'; readonly targetId: number; readonly amount: number }
  | { readonly kind: 'heal'; readonly targetId: number; readonly amount: number };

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

function applyTriggerAction(world: World, action: TriggerAction): void {
  if (!Number.isFinite(action.amount) || action.amount < 0) {
    throw new Error(`Trigger action needs finite non-negative amount, got ${action.amount}`);
  }

  const entity = world.getEntity(action.targetId);

  if (entity === undefined || !entity.active) {
    return;
  }

  if (action.kind === 'damage') {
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

  entity.hp = Math.min(entity.maxHp, entity.hp + action.amount);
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
