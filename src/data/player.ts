import type { StatKey } from './stats';

/**
 * Starting stats of the Chronicker, approved by the project owner on
 * 2026-11-23. Balance values live in `src/data/` so the simulation never hard-
 * codes them; upgrades will modify a copy of this block.
 */
export const playerStats: Readonly<Record<StatKey, number>> = {
  maxHp: 100,
  moveSpeed: 220,
  damage: 10,
  attackSpeed: 2,
  critChance: 0.05,
  critMult: 1.5,
  area: 1,
  projectileCount: 1,
  pierce: 0,
  pickupRadius: 80,
  armor: 0,
  dashCooldown: 2.5,
  luck: 0,
};

/**
 * Body and movement tuning for the player.
 *
 * Dash timings follow docs/02-game-design.md where it defines them
 * (0.2 s invulnerability, cooldown from the stat block); dash duration and
 * speed are the approved proposal for 1.3.
 */
export const playerConfig = {
  /** Body radius in pixels, used for collisions and drawing. */
  radius: 14,
  /** How long the dash burst lasts, seconds. */
  dashDuration: 0.15,
  /** Dash velocity, pixels per second. */
  dashSpeed: 900,
  /** Invulnerability window that starts with the dash, seconds. */
  invulnerableTime: 0.2,
  /** Grace period after taking contact damage, seconds. */
  contactInvulnerability: 0.9,
} as const;

export type PlayerConfig = typeof playerConfig;

/**
 * Second Wind tuning (task 4.5).
 *
 * docs/02 section 8 only promises "one revive per run"; the HP share and grace
 * window are the prototype proposal and will be tuned with the balance pass.
 */
export const reviveConfig = {
  /** HP restored as a fraction of the maximum when a revive triggers. */
  hpFraction: 0.5,
  /** Invulnerability granted by the revive, seconds. */
  invulnerability: 2,
  /** Visual ring spawned at the player when the revive triggers. */
  effectRadius: 90,
  effectDuration: 0.8,
} as const;

export type ReviveConfig = typeof reviveConfig;

/** Build limits from docs/02-game-design.md, section 7. */
export const playerLimits = {
  /** Maximum equipped weapons; passives have their own limit later. */
  maxWeapons: 4,
} as const;

export type PlayerLimits = typeof playerLimits;
