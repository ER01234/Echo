import type { Rarity } from './rarity';
import type { StatModifier, StatModifierSpec } from './stats';
import type { ContentTag } from './tags';

/** Passive upgrades and run-defining mutations (docs/02-game-design.md, section 7). */
export const upgradeKinds = ['passive', 'mutation'] as const;

export type UpgradeKind = (typeof upgradeKinds)[number];

export function isUpgradeKind(value: unknown): value is UpgradeKind {
  return typeof value === 'string' && (upgradeKinds as readonly string[]).includes(value);
}

/**
 * One upgrade offered after a room or sold at the Staging Ground.
 *
 * `modifiers` are authored without a source: `upgradeModifiers()` stamps the
 * upgrade id on them, so `StatBlock.removeModifiersBySource(id)` later removes
 * exactly this upgrade's contribution.
 *
 * The registry is intentionally empty in task 2.1: task 2.6 fills passives and
 * synergies, and the weighted choice in 2.2 consumes this shape. Keeping the
 * shape validated now means later content cannot quietly break the run.
 */
export interface UpgradeDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: UpgradeKind;
  readonly rarity: Rarity;
  readonly tags: readonly ContentTag[];
  /** Player-facing one-liner shown on the choice screen (task 2.2). */
  readonly description: string;
  readonly modifiers: readonly StatModifierSpec[];
}

export const upgradeDefinitions = {} as const satisfies Record<string, UpgradeDefinition>;

export type UpgradeId = keyof typeof upgradeDefinitions;

/** Build `StatBlock`-ready modifiers owned by `upgrade`. */
export function upgradeModifiers(upgrade: UpgradeDefinition): StatModifier[] {
  return upgrade.modifiers.map((modifier) => ({ ...modifier, source: upgrade.id }));
}
