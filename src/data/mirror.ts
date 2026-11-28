/**
 * Tuning for the Antichronicler's mirror copy (task 4.2).
 *
 * The copy is a hostile ghost that borrows the player's Echo (or, without an
 * Echo, the player's own weapons). All numbers live here so the mirror can be
 * balanced without touching the simulation.
 */
export const mirrorConfig = {
  /** Flight speed of the copy, pixels per second. */
  speed: 190,
  /** Preferred distance from the player, pixels. */
  keepDistance: 190,
  /** Closer than this the copy backs away instead of strafing. */
  fleeDistance: 120,
  /** Body radius, pixels. */
  radius: 14,
  /** Base damage of one copied shot before the boss power multiplier. */
  shotDamage: 5,
  /** Lifetime used when the boss phase omits it, seconds. */
  defaultLifetime: 9,
  /** Seconds between orbit-weapon area hits. */
  orbitInterval: 0.6,
  /** Orbit blade ring radius, pixels. */
  orbitRadius: 70,
  /** Orbit blade radius, pixels. */
  orbitBladeRadius: 10,
  /** Seconds between summon-style copied shots. */
  summonInterval: 0.9,
  /** Bolt used for chain/trail/aura weapons the mirror cannot fully copy. */
  fallbackProjectile: {
    speed: 330,
    radius: 5,
    lifetime: 1.2,
    cooldown: 1.1,
  },
  /** Only one copy may exist; a new mirror replaces the old one. */
  maxActive: 1,
} as const;

export type MirrorConfig = typeof mirrorConfig;
