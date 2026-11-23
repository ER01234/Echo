/**
 * Upgrade choice tuning (docs/02-game-design.md, section 4).
 *
 * A room ends with a choice of three upgrades. Rarity weights live in
 * `rarity.ts`; this file only holds the number of cards and the luck scale.
 */
export const upgradeChoiceConfig = {
  /** Cards offered after a room. */
  cards: 3,
  /** Added weight per luck point per rarity tier (see `rarityLuckTiers`). */
  luckWeightPerTier: 1,
} as const;

export type UpgradeChoiceConfig = typeof upgradeChoiceConfig;
