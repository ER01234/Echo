import type { EchoSnapshot } from './echo';

/**
 * Persisted meta-progression save (docs/03-tech-architecture.md, section 3
 * "Меры"; docs/02-game-design.md, sections 6 and 8).
 *
 * Schema v1 stored the two currencies and the bought meta-tree nodes. Schema v2
 * adds the three Echo slots; the v1 -> v2 migration fills them with an empty
 * list, so saves from task 3.1 keep working.
 */
export const saveSchemaVersion = 2;

/**
 * Storage keys. The schema version lives inside the document, not in the key,
 * so a migration can read an old save from the same slot.
 */
export const saveKeys = {
  primary: 'echo.save',
  /** Mirror of the last successful write, read when the primary is corrupt. */
  backup: 'echo.save.backup',
} as const;

/** Bounds that turn hostile or corrupted payloads into safe values. */
export const saveLimits = {
  /** Currency caps keep hostile values from overflowing later arithmetic. */
  maxCurrency: 9_999_999,
  /** The meta tree ships 20 nodes (docs/02); the rest is headroom. */
  maxNodes: 64,
  /** Content ids are short keys; anything longer is garbage. */
  maxNodeIdLength: 64,
  /** Bigger payloads are rejected before JSON parsing. */
  maxRawLength: 65_536,
  /** Migration chain guard: no schema needs more steps than this. */
  maxMigrationSteps: 16,
} as const;

/** Fresh-account values. */
export const saveDefaults = {
  shards: 0,
  memory: 0,
} as const;

export interface SaveMetaProgress {
  /** Meta currency: earned in runs, spent in the hub (docs/02 section 8). */
  shards: number;
  /** Unlocks characters, weapons and Echo slots (docs/02 section 8). */
  memory: number;
  /** Bought meta-tree node ids in purchase order. */
  purchasedNodes: string[];
}

export interface SaveData {
  schemaVersion: number;
  meta: SaveMetaProgress;
  /** Echoes born by finished runs, newest first (docs/02 section 6). */
  echoes: EchoSnapshot[];
}
