/**
 * Combat stat vocabulary (docs/02-game-design.md, section 5).
 *
 * Only the names live here: actual values come from per-entity data, and all
 * runtime changes go through `StatBlock`. Percentages are fractions, so
 * `addPct: 0.1` means +10%.
 */
export const statKeys = [
  'maxHp',
  'moveSpeed',
  'damage',
  'attackSpeed',
  'critChance',
  'critMult',
  'area',
  'projectileCount',
  'pierce',
  'pickupRadius',
  'armor',
  'dashCooldown',
  'luck',
] as const;

export type StatKey = (typeof statKeys)[number];

export type StatModifierKind = 'flat' | 'addPct' | 'mult';

/**
 * A stat change as authored in content data, before it has an owner.
 *
 * Data files omit `source` because the registry entry that owns the modifier
 * supplies it when the upgrade is applied (see `upgradeModifiers`), so an
 * upgrade id never has to be repeated in every modifier.
 */
export interface StatModifierSpec {
  readonly stat: StatKey;
  readonly kind: StatModifierKind;
  readonly value: number;
}

/**
 * One applied stat change from an upgrade, mutation, meta node or status.
 *
 * `source` identifies the origin (upgrade id, weapon id, ...) so the whole
 * contribution can be removed when its source goes away.
 */
export interface StatModifier extends StatModifierSpec {
  readonly source: string;
}

/** Stats that must stay whole numbers (projectile/pierce counts). */
export const integerStats: readonly StatKey[] = ['projectileCount', 'pierce'];

/** Valid range for stats where the domain is bounded. */
export const statRanges: Readonly<
  Partial<Record<StatKey, { readonly min: number; readonly max: number }>>
> = {
  critChance: { min: 0, max: 1 },
};
