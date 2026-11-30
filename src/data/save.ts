import { defaultCharacterId } from './characters';
import type { CharacterId } from './characters';
import type { EchoSnapshot } from './echo';
import type { EffectsSettings } from './effect-settings';
import { memoryRankConfig } from './memory';
import type { SeedMode } from './seed';
import type { AudioSettings } from './settings';
import type { TutorialProgress } from './tutorial';

/**
 * Persisted meta-progression save (docs/03-tech-architecture.md, section 3
 * "Меры"; docs/02-game-design.md, sections 6 and 8).
 *
 * Schema v1 stored the two currencies and the bought meta-tree nodes. Schema v2
 * added the three Echo slots. Schema v3 adds the hub selection (character and
 * the Echo picked for the next run), so the hub works after a reload; schema v4
 * adds unlock progress (characters and the bosses whose first kill paid
 * Memory). Schema v5 adds achievements, the finished-run counter and the
 * repeatable Memory rank; schema v6 adds the run-seed mode; schema v7 adds the
 * audio settings (music and effect volume plus mute); schema v8 adds the visual
 * effect switches (screen shake and damage numbers); schema v9 adds the
 * tutorial hints already shown to this profile. Every migration fills the new
 * fields with their defaults.
 */
export const saveSchemaVersion = 9;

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
  /** The roster ships four characters; the rest is headroom. */
  maxProgressCharacters: 8,
  /** Three bosses ship; the rest is headroom. */
  maxProgressBosses: 8,
  /** The registry ships ten achievements; the rest is headroom. */
  maxProgressAchievements: 32,
  /** Repeatable Memory rank ceiling, shared with the purchase rules. */
  maxMemoryRanks: memoryRankConfig.maxRanks,
  /** The tutorial ships three hints; the rest is headroom. */
  maxTutorialHints: 8,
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

/**
 * What the hub remembers between sessions (task 3.6).
 *
 * `selectedEchoAt` is the `createdAt` of the chosen snapshot, not an index: the
 * store reorders when an Echo is evicted, while a timestamp keeps pointing at
 * the same memory. `noEcho` records a deliberate "run without an Echo"; without
 * it a fresh save (nullable timestamp, `noEcho: false`) means "not picked yet",
 * so the hub pre-selects the strongest stored Echo. Schema v6 adds `seedMode`:
 * the daily seed itself is derived from the UTC date, so only the mode is
 * worth storing.
 */
export interface SaveHubState {
  characterId: CharacterId;
  selectedEchoAt: number | null;
  noEcho: boolean;
  seedMode: SeedMode;
}

/**
 * Permanent unlock progress (schema v4; achievements and the Memory rank were
 * added in v5).
 *
 * `characters` lists the roster entries the player may pick; the starter is
 * always present. `bosses` records every boss whose first kill already paid
 * Memory, so repeating a kill cannot farm the second currency. `achievements`
 * is the same guard for achievement payouts, `runs` counts finished runs and
 * `memoryRanks` is the repeatable Echo-power purchase.
 */
export interface SaveProgress {
  characters: CharacterId[];
  bosses: string[];
  achievements: string[];
  runs: number;
  memoryRanks: number;
}

export interface SaveData {
  schemaVersion: number;
  meta: SaveMetaProgress;
  /** Echoes born by finished runs, oldest first (docs/02 section 6). */
  echoes: EchoSnapshot[];
  hub: SaveHubState;
  progress: SaveProgress;
  /** Music and effect volume plus mute (task 5.1). */
  settings: AudioSettings;
  /** Screen shake and damage-number switches (task 5.2). */
  effects: EffectsSettings;
  /** In-run tutorial hints already shown (task 5.3). */
  tutorial: TutorialProgress;
}

/** A fresh unlock state: only the starting character, no credit yet. */
export function createDefaultProgress(): SaveProgress {
  return {
    characters: [defaultCharacterId],
    bosses: [],
    achievements: [],
    runs: 0,
    memoryRanks: 0,
  };
}

/** A fresh hub selection: the starting character, no Echo, standard seed. */
export function createDefaultHubState(): SaveHubState {
  return {
    characterId: defaultCharacterId,
    selectedEchoAt: null,
    noEcho: false,
    seedMode: 'default',
  };
}
