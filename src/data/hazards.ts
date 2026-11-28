import type { PaletteColor } from './palette';

/**
 * A damaging floor zone that enemies leave behind.
 *
 * Biome 2 introduces toxic ground: the Rotter bursts into a pool on death and
 * the Mother of Mires covers the arena after her slam. Unlike the weapon
 * `PuddleSpec`, a hazard damages the player directly instead of applying a
 * status to enemies, so it lives in its own data type.
 *
 * The tick is a plain damage hit without invulnerability frames: `damage` is
 * charged once per `tickInterval`, which keeps a pool threatening but not
 * instantly lethal.
 */
export interface HazardSpec {
  /** Pool radius, pixels. */
  readonly radius: number;
  /** Seconds the pool stays on the floor. */
  readonly duration: number;
  /** Seconds between damage ticks. */
  readonly tickInterval: number;
  /** Damage per tick. */
  readonly damage: number;
  /** Palette key for the pool and its warning. */
  readonly color: PaletteColor;
}

export const hazardConfig = {
  /** Hard cap; the oldest pool is dropped when a new one does not fit. */
  maxActive: 32,
} as const;

export type HazardConfig = typeof hazardConfig;
