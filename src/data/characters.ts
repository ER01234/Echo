import type { AbilityId } from './abilities';
import { abilityDefinitions } from './abilities';
import type { EnemyId } from './enemies';
import type { PaletteColor } from './palette';
import { playerStats } from './player';
import type { StatKey } from './stats';
import type { WeaponId } from './weapons';

/**
 * Playable characters (docs/02-game-design.md, section 8).
 *
 * Task 4.4 ships the other three characters, so every roster entry now has its
 * own starting stats, starting weapon, signature ability and unlock rule. The
 * unlock itself is save progress (`progress.characters`); this file only says
 * what the rule is.
 */
export const characterIds = ['chronicler', 'pyromancer', 'necromancer', 'warden'] as const;

export type CharacterId = (typeof characterIds)[number];

/** How a character joins the roster. */
export type CharacterUnlock =
  /** Available on a fresh save. */
  | { readonly kind: 'start' }
  /** Unlocked automatically by defeating the named boss for the first time. */
  | { readonly kind: 'boss'; readonly bossId: EnemyId }
  /** Bought in the hub for Memory. */
  | { readonly kind: 'memory'; readonly cost: number };

export interface CharacterDefinition {
  readonly id: CharacterId;
  readonly name: string;
  /** Signature ability from docs/02 section 8. */
  readonly abilityId: AbilityId;
  /** One line for the hub card. */
  readonly description: string;
  /** Palette key for the card accent and the player glow. */
  readonly color: PaletteColor;
  /** Weapon the run starts with. */
  readonly startingWeaponId: WeaponId;
  /** Absolute overrides on top of the Chronicker base block. */
  readonly statOverrides: Readonly<Partial<Record<StatKey, number>>>;
  readonly unlock: CharacterUnlock;
}

export const characterDefinitions = {
  chronicler: {
    id: 'chronicler',
    name: 'ХРОНИКЁР',
    abilityId: 'pause',
    description: 'БАЛАНС. Q — ЗАМЕДЛЕНИЕ ВРАГОВ НА 3 С.',
    color: 'echo',
    startingWeaponId: 'sparkWand',
    statOverrides: {},
    unlock: { kind: 'start' },
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'ПИРОМАНКА',
    abilityId: 'flash',
    description: 'УРОН И ОГОНЬ. Q — ВЗРЫВ С ГОРЕНИЕМ.',
    color: 'fire',
    startingWeaponId: 'fireball',
    statOverrides: {
      maxHp: 85,
      moveSpeed: 225,
      damage: 12,
      attackSpeed: 1.9,
    },
    unlock: { kind: 'memory', cost: 2 },
  },
  necromancer: {
    id: 'necromancer',
    name: 'НЕКРОМАНТ',
    abilityId: 'raise',
    description: 'ПРИЗЫВ. Q — ТРИ ДУХА НА 8 С.',
    color: 'poison',
    startingWeaponId: 'spiritSummon',
    statOverrides: {
      maxHp: 90,
      moveSpeed: 215,
      damage: 9,
      attackSpeed: 2.1,
    },
    unlock: { kind: 'boss', bossId: 'stoneGuardian' },
  },
  warden: {
    id: 'warden',
    name: 'СТРАЖ',
    abilityId: 'bastion',
    description: 'HP И ЩИТ. Q — БАСТИОН НА 5 С.',
    color: 'steel',
    startingWeaponId: 'orbitBlades',
    statOverrides: {
      maxHp: 130,
      moveSpeed: 195,
      damage: 9,
      attackSpeed: 1.8,
    },
    unlock: { kind: 'boss', bossId: 'mireMother' },
  },
} as const satisfies Record<CharacterId, CharacterDefinition>;

/** The character every fresh save starts with (docs/02 section 8). */
export const defaultCharacterId: CharacterId = 'chronicler';

/** Roster order used by the hub. */
export const characterRoster: readonly CharacterDefinition[] = characterIds.map(
  (id) => characterDefinitions[id],
);

/** The character's own base stats, before upgrades and meta nodes. */
export function characterBaseStats(id: CharacterId): Readonly<Record<StatKey, number>> {
  return { ...playerStats, ...characterDefinitions[id].statOverrides };
}

/** Display name of the character's ability, borrowed from the ability data. */
export function characterAbilityName(id: CharacterId): string {
  return abilityDefinitions[characterDefinitions[id].abilityId].name;
}

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && Object.hasOwn(characterDefinitions, value);
}

/**
 * The requested character when it exists, otherwise the starter.
 *
 * This only checks that the id is part of the roster; whether the player has
 * unlocked it is save progress and is decided by `meta/progress.ts`.
 */
export function characterOrStarter(value: unknown): CharacterId {
  return isCharacterId(value) ? value : defaultCharacterId;
}
