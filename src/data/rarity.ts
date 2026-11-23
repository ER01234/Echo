/**
 * Upgrade rarities (docs/02-game-design.md, section 7).
 *
 * Base weights and the `luck` scaling belong to the upgrade-choice system in
 * task 2.2. Task 2.1 only needs the vocabulary to type and validate content.
 */
export const rarities = ['common', 'rare', 'epic', 'legendary'] as const;

export type Rarity = (typeof rarities)[number];

export function isRarity(value: unknown): value is Rarity {
  return typeof value === 'string' && (rarities as readonly string[]).includes(value);
}
