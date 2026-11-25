import type { ContentTag } from './tags';

/**
 * Tag Resonance (docs/02-game-design.md, section 6).
 *
 * When the player's dominant tag matches the Echo's dominant tag, one bonus of
 * that tag activates. docs/02 only spells out the fire example (+30% to burning
 * enemies); the other four are the approved task 3.5 design.
 */
export type ResonanceBonus =
  | { readonly kind: 'burningDamage'; readonly multiplier: number }
  | { readonly kind: 'poisonStacks'; readonly extraStacks: number }
  | { readonly kind: 'shockTargets'; readonly extraTargets: number }
  | { readonly kind: 'summonRate'; readonly fireIntervalMultiplier: number }
  | { readonly kind: 'contactArmor'; readonly damageMultiplier: number };

export interface ResonanceDefinition {
  readonly tag: ContentTag;
  readonly name: string;
  readonly description: string;
  readonly bonus: ResonanceBonus;
}

export const resonanceDefinitions = {
  fire: {
    tag: 'fire',
    name: 'ПЛАМЯ',
    description: 'Горящие враги получают +30% урона',
    bonus: { kind: 'burningDamage', multiplier: 1.3 },
  },
  poison: {
    tag: 'poison',
    name: 'ЗАРАЗА',
    description: 'Отравление накладывает +1 стак',
    bonus: { kind: 'poisonStacks', extraStacks: 1 },
  },
  lightning: {
    tag: 'lightning',
    name: 'ЦЕПЬ',
    description: 'Шок бьёт на 1 цель больше',
    bonus: { kind: 'shockTargets', extraTargets: 1 },
  },
  summon: {
    tag: 'summon',
    name: 'ХОР',
    description: 'Духи стреляют на 25% чаще',
    bonus: { kind: 'summonRate', fireIntervalMultiplier: 0.8 },
  },
  guard: {
    tag: 'guard',
    name: 'БАСТИОН',
    description: 'Контактный урон врагов −30%',
    bonus: { kind: 'contactArmor', damageMultiplier: 0.7 },
  },
} as const satisfies Record<ContentTag, ResonanceDefinition>;

export type ResonanceDefinitions = typeof resonanceDefinitions;

/** HUD copy for the active resonance line. */
export const resonanceUi = {
  label: 'РЕЗОНАНС',
  separator: ' · ',
} as const;
