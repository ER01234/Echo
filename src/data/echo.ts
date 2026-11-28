import type { CharacterId } from './characters';
import type { ContentTag } from './tags';
import type { WeaponId } from './weapons';

/**
 * Echo snapshots (docs/02-game-design.md, section 6).
 *
 * A finished run leaves a ghost of its build: character, weapons, upgrades,
 * tag counts and depth. The snapshot is stored in the save and later picked in
 * the hub (task 3.6), so it is versioned data, not a render object.
 */
export const echoConfig = {
  /** docs/02 section 6: up to three Echoes are kept. */
  maxSlots: 3,
  /** Longest stored display name; names are generated, not authored. */
  maxNameLength: 48,
  /** Upgrades kept per snapshot; a prototype run picks only a handful. */
  maxUpgrades: 32,
  /** Tags are counters; a hostile save must not store huge numbers. */
  maxTagCount: 999,
} as const;

export type EchoConfig = typeof echoConfig;

/**
 * Combat tuning for the Echo ally (task 3.4).
 *
 * docs/02 section 6 defines the power curve and the "2-3 cells" follow
 * distance; the rest is prototype tuning kept next to the formula.
 */
export const echoCombatConfig = {
  /** docs/02 section 6: power = 0.4 + 0.1 * depthIndex, capped at 1.2. */
  powerBase: 0.4,
  powerPerDepth: 0.1,
  maxPower: 1.2,
  /** Distance behind the player the ghost settles at, px (~2.3 grid cells). */
  followDistance: 150,
  /** Speed while catching up, px/s. */
  followSpeed: 320,
  /** Stop this close to the follow point so the ghost does not jitter. */
  arriveDistance: 6,
  /** Body radius for drawing and projectile spawn offsets. */
  radius: 10,
  /** Name label offset above the ghost, px. */
  nameOffsetY: 28,
  /**
   * Simple bolt used when the snapshot carries a weapon whose full behaviour is
   * player-only (chain, trail, aura). Keeps the Echo useful with any build.
   */
  fallbackProjectile: {
    speed: 340,
    radius: 5,
    lifetime: 1.2,
    cooldown: 1.1,
  },
} as const;

export type EchoCombatConfig = typeof echoCombatConfig;

/** One Echo exactly as docs/02 section 6 describes it. */
export interface EchoSnapshot {
  /** Character the run used; only the Chronicker ships until task 4.4. */
  readonly character: CharacterId;
  readonly weapons: readonly WeaponId[];
  /** Picked passive upgrade ids, without duplicates. */
  readonly upgrades: readonly string[];
  readonly tags: Readonly<Record<ContentTag, number>>;
  /** Room index the run reached (docs/02 section 6: 0..9). */
  readonly depthReached: number;
  /** Creation time in ms. Injected by the caller: this layer has no clock. */
  readonly createdAt: number;
  readonly name: string;
}
