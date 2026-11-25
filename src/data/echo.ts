import type { ContentTag } from './tags';
import type { WeaponId } from './weapons';

/**
 * Echo snapshots (docs/02-game-design.md, section 6).
 *
 * A finished run leaves a ghost of its build: character, weapons, upgrades,
 * tag counts and depth. The snapshot is stored in the save and later picked in
 * the hub (task 3.6), so it is versioned data, not a render object.
 */
export const defaultCharacterId = 'chronicler';

export const echoConfig = {
  /** docs/02 section 6: up to three Echoes are kept. */
  maxSlots: 3,
  /** Longest stored display name; names are generated, not authored. */
  maxNameLength: 48,
  /** Upgrades kept per snapshot; a prototype run picks only a handful. */
  maxUpgrades: 32,
  /** Tags are counters; a hostile save must not store huge numbers. */
  maxTagCount: 999,
  /** Longest character id accepted from a save. */
  maxCharacterLength: 32,
} as const;

export type EchoConfig = typeof echoConfig;

/** One Echo exactly as docs/02 section 6 describes it. */
export interface EchoSnapshot {
  /** Character id; `chronicler` until task 4.4 ships the character select. */
  readonly character: string;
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
