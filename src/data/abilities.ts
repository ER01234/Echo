import type { PaletteColor } from './palette';
import type { StatusId } from './statuses';
import type { ContentTag } from './tags';

/**
 * Signature abilities of the four characters (docs/02 section 8).
 *
 * docs/02 section 12 fixes the control: the ability fires on `Q` or the right
 * mouse button and has a 12-20 second cooldown. Every number lives here so the
 * simulation only reads the definition it is handed.
 */
export const abilityIds = ['pause', 'flash', 'raise', 'bastion'] as const;

export type AbilityId = (typeof abilityIds)[number];

interface AbilityBase {
  readonly id: AbilityId;
  readonly name: string;
  /** One line shown in the hub and on the HUD. */
  readonly description: string;
  /** Seconds between uses; docs/02 keeps this in the 12-20 second range. */
  readonly cooldown: number;
  /** Palette key for the HUD label and the ability effect. */
  readonly color: PaletteColor;
  /** Tag carried by ability damage, used by synergies; absent when harmless. */
  readonly tag?: ContentTag;
}

/** Chronicker: slow every hostile body for a short while. */
export interface PauseAbilityDefinition extends AbilityBase {
  readonly kind: 'pause';
  readonly duration: number;
  /** Movement and attack speed multiplier while the pause is active. */
  readonly timeScale: number;
}

/** Pyromancer: an immediate fiery blast around the player. */
export interface FlashAbilityDefinition extends AbilityBase {
  readonly kind: 'flash';
  readonly radius: number;
  /** Multiplier applied to the player's `damage` stat. */
  readonly damageMultiplier: number;
  /** Status applied to every survivor inside the blast. */
  readonly status: StatusId;
}

/** Necromancer: temporary spectral allies that fight for the player. */
export interface RaiseAbilityDefinition extends AbilityBase {
  readonly kind: 'raise';
  readonly count: number;
  /** Seconds the spirits stay in the world. */
  readonly duration: number;
  readonly followDistance: number;
  readonly followSpeed: number;
  readonly range: number;
  readonly fireInterval: number;
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileLifetime: number;
  /** Multiplier applied to the player's `damage` stat. */
  readonly damageMultiplier: number;
}

/** Warden: a damage shield plus a slowing shockwave. */
export interface BastionAbilityDefinition extends AbilityBase {
  readonly kind: 'bastion';
  /** Damage the shield absorbs before the player's HP is touched. */
  readonly shield: number;
  /** Seconds the shield lasts. */
  readonly duration: number;
  /** Enemies this close are slowed when the shield goes up. */
  readonly pulseRadius: number;
}

export type AbilityDefinition =
  | PauseAbilityDefinition
  | FlashAbilityDefinition
  | RaiseAbilityDefinition
  | BastionAbilityDefinition;

export const abilityDefinitions = {
  pause: {
    id: 'pause',
    kind: 'pause',
    name: 'ПАУЗА',
    description: 'Замедляет врагов и босса на 3 с',
    cooldown: 18,
    duration: 3,
    timeScale: 0.35,
    color: 'echo',
  },
  flash: {
    id: 'flash',
    kind: 'flash',
    name: 'ВСПЫШКА',
    description: 'Взрыв вокруг: 250% урона и Горение',
    cooldown: 14,
    radius: 190,
    damageMultiplier: 2.5,
    status: 'burning',
    color: 'fire',
    tag: 'fire',
  },
  raise: {
    id: 'raise',
    kind: 'raise',
    name: 'ПОДНЯТЬ',
    description: 'Три духа сражаются за вас 8 с',
    cooldown: 16,
    count: 3,
    duration: 8,
    followDistance: 64,
    followSpeed: 260,
    range: 340,
    fireInterval: 0.75,
    projectileSpeed: 460,
    projectileRadius: 4,
    projectileLifetime: 1.1,
    damageMultiplier: 0.5,
    color: 'poison',
    tag: 'summon',
  },
  bastion: {
    id: 'bastion',
    kind: 'bastion',
    name: 'БАСТИОН',
    description: 'Щит на 60 урона и Замедление врагов',
    cooldown: 15,
    shield: 60,
    duration: 5,
    pulseRadius: 190,
    color: 'steel',
    tag: 'guard',
  },
} as const satisfies Record<AbilityId, AbilityDefinition>;

export function isAbilityId(value: unknown): value is AbilityId {
  return typeof value === 'string' && Object.hasOwn(abilityDefinitions, value);
}
