import type { PaletteColor } from './palette';
import type { ContentTag } from './tags';

/** Status vocabulary from docs/02-game-design.md, section 5. */
export const statusIds = ['burning', 'poison', 'shock', 'slow'] as const;

export type StatusId = (typeof statusIds)[number];

export function isStatusId(value: unknown): value is StatusId {
  return typeof value === 'string' && (statusIds as readonly string[]).includes(value);
}

/**
 * Visual priority when an enemy has several statuses and only one ring is
 * drawn. Damage-over-time statuses lose to the short flashy Shock.
 */
export const statusVisualOrder: readonly StatusId[] = ['shock', 'burning', 'poison', 'slow'];

/**
 * One status effect. Numbers are the approved proposal for task 2.4 and will be
 * tuned by the balance pass in task 5.5.
 *
 * `tickDamage` is per stack per tick; `maxStacks` lets Poison build up while
 * Burning only refreshes. Shock is a brief visual linger around an instant
 * chain, so it has no ticks and no slow; Slow has no damage.
 */
export interface StatusDefinition {
  readonly id: StatusId;
  readonly name: string;
  /** Palette key for the enemy indicator ring. */
  readonly color: PaletteColor;
  /** Tag used for kill events caused by this status; null for utility statuses. */
  readonly tag: ContentTag | null;
  /** Lifetime in seconds. */
  readonly duration: number;
  /** Seconds between damage ticks; 0 disables ticking. */
  readonly tickInterval: number;
  /** Damage per tick per stack; 0 disables damage. */
  readonly tickDamage: number;
  /** Maximum stacks; each application adds one up to this limit. */
  readonly maxStacks: number;
  /** Movement multiplier while active (1 = no slow). */
  readonly speedMultiplier: number;
  /** Shock: chain radius in pixels; 0 disables chaining. */
  readonly chainRadius: number;
  /** Shock: damage per chained target. */
  readonly chainDamage: number;
  /** Shock: maximum extra targets in one chain. */
  readonly maxChainTargets: number;
}

export const statusDefinitions = {
  burning: {
    id: 'burning',
    name: 'Горение',
    color: 'fire',
    tag: 'fire',
    duration: 3,
    tickInterval: 0.5,
    tickDamage: 2,
    maxStacks: 1,
    speedMultiplier: 1,
    chainRadius: 0,
    chainDamage: 0,
    maxChainTargets: 0,
  },
  poison: {
    id: 'poison',
    name: 'Отравление',
    color: 'poison',
    tag: 'poison',
    duration: 4,
    tickInterval: 0.5,
    tickDamage: 1,
    maxStacks: 5,
    speedMultiplier: 1,
    chainRadius: 0,
    chainDamage: 0,
    maxChainTargets: 0,
  },
  shock: {
    id: 'shock',
    name: 'Шок',
    color: 'shock',
    tag: 'lightning',
    duration: 0.5,
    tickInterval: 0,
    tickDamage: 0,
    maxStacks: 1,
    speedMultiplier: 1,
    chainRadius: 140,
    chainDamage: 3,
    maxChainTargets: 3,
  },
  slow: {
    id: 'slow',
    name: 'Замедление',
    color: 'slow',
    tag: null,
    duration: 2.5,
    tickInterval: 0,
    tickDamage: 0,
    maxStacks: 1,
    speedMultiplier: 0.6,
    chainRadius: 0,
    chainDamage: 0,
    maxChainTargets: 0,
  },
} as const satisfies Record<StatusId, StatusDefinition>;

export type StatusDefinitions = typeof statusDefinitions;
