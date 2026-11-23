import type { PaletteColor } from './palette';

/**
 * Upgrade rarities (docs/02-game-design.md, section 7).
 *
 * Base weights and the `luck` scaling belong to the upgrade-choice system in
 * task 2.2. The strings are stable identifiers used by saves and by the choice
 * UI.
 */
export const rarities = ['common', 'rare', 'epic', 'legendary'] as const;

export type Rarity = (typeof rarities)[number];

export function isRarity(value: unknown): value is Rarity {
  return typeof value === 'string' && (rarities as readonly string[]).includes(value);
}

/**
 * Base rarity weights from docs/02 section 7: 60% / 28% / 10% / 2%.
 * They sum to 1, so they can also be read as probabilities at `luck = 0`.
 */
export const rarityWeights: Readonly<Record<Rarity, number>> = {
  common: 0.6,
  rare: 0.28,
  epic: 0.1,
  legendary: 0.02,
};

/**
 * Luck sensitivity per rarity. Weight is `base * (1 + luck * tier * scale)`,
 * so a point of luck never makes a common card more likely; it only inflates
 * the higher tiers relative to it. Commons sit at tier 0.
 */
export const rarityLuckTiers: Readonly<Record<Rarity, number>> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

/**
 * Rarity colours used by the choice cards, from the documented palette
 * mapping in `palette.ts`.
 */
export const rarityPaletteKeys: Readonly<Record<Rarity, PaletteColor>> = {
  common: 'muted',
  rare: 'slow',
  epic: 'resonance',
  legendary: 'shard',
};
