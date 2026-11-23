/**
 * Weapon definitions.
 *
 * Task 1.5 adds the first weapon, the Spark Wand; the remaining seven and their
 * levels arrive in tasks 2.5 and 4.3. Values are the approved proposal, since
 * docs/02-game-design.md describes the weapon but not its numbers.
 */
export interface WeaponDefinition {
  readonly id: string;
  readonly name: string;
  /** Multiplier applied to the player's `damage` stat. */
  readonly damageMultiplier: number;
  /** Projectile speed in pixels per second. */
  readonly projectileSpeed: number;
  /** Projectile body radius in pixels. */
  readonly projectileRadius: number;
  /** Projectile lifetime in seconds; range is speed * lifetime. */
  readonly projectileLifetime: number;
  /** Auto-aim search radius around the player, pixels. */
  readonly aimRange: number;
}

export const weaponDefinitions = {
  sparkWand: {
    id: 'sparkWand',
    name: 'Искровой жезл',
    damageMultiplier: 1,
    projectileSpeed: 520,
    projectileRadius: 5,
    projectileLifetime: 1.2,
    aimRange: 760,
  },
} as const satisfies Record<string, WeaponDefinition>;

export type WeaponId = keyof typeof weaponDefinitions;
