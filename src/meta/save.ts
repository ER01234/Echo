import { isAchievementId } from '../data/achievements';
import { characterRoster, defaultCharacterId, isCharacterId } from '../data/characters';
import type { CharacterId } from '../data/characters';
import { createDefaultEffectsSettings, sanitizeEffectsSettings } from '../data/effect-settings';
import { isBossId } from '../data/enemies';
import { isSeedMode } from '../data/seed';
import { createDefaultAudioSettings, sanitizeAudioSettings } from '../data/settings';
import { createDefaultTutorialProgress } from '../data/tutorial';
import {
  createDefaultHubState,
  createDefaultProgress,
  saveDefaults,
  saveKeys,
  saveLimits,
  saveSchemaVersion,
  type SaveData,
  type SaveHubState,
  type SaveProgress,
} from '../data/save';
import { sanitizeEchoes } from './echo';
import { sanitizeTutorialProgress } from './tutorial';

/**
 * Save layer for meta progression: schema, migrations, garbage protection
 * and the backup slot.
 *
 * This module is pure on purpose. It knows nothing about `window`, the clock or
 * the browser storage API; it talks to a `SaveStorage` handed in by the caller.
 * `storage.ts` provides the browser adapter, tests provide an in-memory map.
 */

/** Minimal storage surface. `read` may return null, `write` may throw. */
export interface SaveStorage {
  read(key: string): string | null;
  write(key: string, value: string): void;
}

/** Where a loaded save came from; useful for diagnostics and UI hints. */
export const saveSources = ['primary', 'backup', 'default'] as const;

export type SaveSource = (typeof saveSources)[number];

export interface SaveLoadResult {
  readonly save: SaveData;
  readonly source: SaveSource;
}

/**
 * One schema upgrade step. `migrate` receives the raw parsed document and must
 * return the next version, still as a plain object. The runner stamps
 * `schemaVersion` itself, so a step only has to transform the payload.
 */
export interface SaveMigration {
  readonly from: number;
  readonly to: number;
  migrate(save: Readonly<Record<string, unknown>>): Record<string, unknown>;
}

/**
 * Shipped schema upgrades. Version 1 stored currencies and meta nodes; version
 * 2 adds the Echo slots; version 3 adds the hub selection; version 4 adds the
 * unlock progress; version 5 adds achievements and the repeatable Memory rank;
 * version 6 adds the seed mode; version 7 adds the audio settings; version 8
 * adds the visual effect switches; version 9 adds the tutorial progress. Each
 * step only has to create its new fields, so saves from any earlier build keep
 * working.
 */
export const saveMigrations: readonly SaveMigration[] = [
  {
    from: 1,
    to: 2,
    migrate: (save) => ({ ...save, echoes: [] }),
  },
  {
    from: 2,
    to: 3,
    migrate: (save) => ({ ...save, hub: createDefaultHubState() }),
  },
  {
    from: 3,
    to: 4,
    migrate: (save) => ({ ...save, progress: createDefaultProgress() }),
  },
  {
    from: 4,
    to: 5,
    migrate: (save) => {
      const progress = isPlainObject(save.progress) ? save.progress : createDefaultProgress();

      return {
        ...save,
        progress: { ...progress, achievements: [], runs: 0, memoryRanks: 0 },
      };
    },
  },
  {
    from: 5,
    to: 6,
    migrate: (save) => {
      const hub = isPlainObject(save.hub) ? save.hub : createDefaultHubState();

      return { ...save, hub: { ...hub, seedMode: 'default' } };
    },
  },
  {
    from: 6,
    to: 7,
    migrate: (save) => ({ ...save, settings: createDefaultAudioSettings() }),
  },
  {
    from: 7,
    to: 8,
    migrate: (save) => ({ ...save, effects: createDefaultEffectsSettings() }),
  },
  {
    from: 8,
    to: 9,
    migrate: (save) => ({ ...save, tutorial: createDefaultTutorialProgress() }),
  },
];

/** A new account: current version, zero currencies, empty tree and Echoes. */
export function createDefaultSave(): SaveData {
  return {
    schemaVersion: saveSchemaVersion,
    meta: {
      shards: saveDefaults.shards,
      memory: saveDefaults.memory,
      purchasedNodes: [],
    },
    echoes: [],
    hub: createDefaultHubState(),
    progress: createDefaultProgress(),
    settings: createDefaultAudioSettings(),
    effects: createDefaultEffectsSettings(),
    tutorial: createDefaultTutorialProgress(),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read an own property only: inherited junk must not become save data. */
function ownValue(source: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
}

function ownObject(
  source: Readonly<Record<string, unknown>>,
  key: string,
): Readonly<Record<string, unknown>> | null {
  const value = ownValue(source, key);
  return isPlainObject(value) ? value : null;
}

function readCurrency(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  const whole = Math.floor(value);

  return Math.min(saveLimits.maxCurrency, Math.max(0, whole));
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;

    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }

  return false;
}

function readNodeIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const ids: string[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (ids.length >= saveLimits.maxNodes) {
      break;
    }

    if (typeof item !== 'string') {
      continue;
    }

    const id = item.trim();

    if (id.length === 0 || id.length > saveLimits.maxNodeIdLength) {
      continue;
    }

    if (hasControlCharacter(id) || seen.has(id)) {
      continue;
    }

    seen.add(id);
    ids.push(id);
  }

  return ids;
}

function readTimestamp(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    return null;
  }

  return value;
}

function readCharacterIds(value: unknown): CharacterId[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const ids: CharacterId[] = [];

  for (const item of value) {
    if (ids.length >= saveLimits.maxProgressCharacters) {
      break;
    }

    if (isCharacterId(item) && !ids.includes(item)) {
      ids.push(item);
    }
  }

  return ids;
}

function readBossIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const ids: string[] = [];

  for (const item of value) {
    if (ids.length >= saveLimits.maxProgressBosses) {
      break;
    }

    if (isBossId(item) && !ids.includes(item)) {
      ids.push(item);
    }
  }

  return ids;
}

function readAchievementIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const ids: string[] = [];

  for (const item of value) {
    if (ids.length >= saveLimits.maxProgressAchievements) {
      break;
    }

    if (isAchievementId(item) && !ids.includes(item)) {
      ids.push(item);
    }
  }

  return ids;
}

/** Bought Memory ranks are a small bounded counter, never a free number. */
function readMemoryRanks(value: unknown): number {
  return Math.min(saveLimits.maxMemoryRanks, readCurrency(value, 0));
}

/**
 * Sanitize permanent unlock progress.
 *
 * The starter is always unlocked. A recorded boss kill also unlocks the
 * character tied to it, so a save edited by hand cannot leave a boss reward
 * half-applied; the other direction (an unlocked character without a kill) is
 * legal because the Pyromancer is bought rather than earned.
 */
export function sanitizeProgress(raw: unknown): SaveProgress {
  const source = isPlainObject(raw) ? raw : {};
  const characters: CharacterId[] = [defaultCharacterId];
  const bosses = readBossIds(ownValue(source, 'bosses'));
  const add = (id: CharacterId): void => {
    if (!characters.includes(id)) {
      characters.push(id);
    }
  };

  for (const id of readCharacterIds(ownValue(source, 'characters'))) {
    add(id);
  }

  for (const bossId of bosses) {
    for (const definition of characterRoster) {
      if (definition.unlock.kind === 'boss' && definition.unlock.bossId === bossId) {
        add(definition.id);
      }
    }
  }

  return {
    characters,
    bosses,
    achievements: readAchievementIds(ownValue(source, 'achievements')),
    runs: readCurrency(ownValue(source, 'runs'), 0),
    memoryRanks: readMemoryRanks(ownValue(source, 'memoryRanks')),
  };
}

/**
 * Sanitize the hub selection.
 *
 * Unknown or still-locked characters fall back to the starting character, so a
 * save edited by hand cannot put an unfinished character into a run. The Echo
 * timestamp is only an identifier: whether it still points at a stored Echo is
 * decided by `meta/hub.ts` when the run starts. An unknown seed mode falls back
 * to the standard seed.
 */
export function sanitizeHubState(
  raw: unknown,
  unlocked: readonly CharacterId[] = [defaultCharacterId],
): SaveHubState {
  const source = isPlainObject(raw) ? raw : {};
  const noEcho = ownValue(source, 'noEcho') === true;
  const requested = ownValue(source, 'characterId');
  const requestedSeedMode = ownValue(source, 'seedMode');
  const characterId =
    isCharacterId(requested) && unlocked.includes(requested) ? requested : defaultCharacterId;

  return {
    characterId,
    selectedEchoAt: noEcho ? null : readTimestamp(ownValue(source, 'selectedEchoAt')),
    noEcho,
    seedMode: isSeedMode(requestedSeedMode) ? requestedSeedMode : 'default',
  };
}

/**
 * Build a valid save document from anything.
 *
 * The result is assembled from scratch, never spread from the input, so
 * unknown keys, inherited properties and `__proto__` payloads cannot leak into
 * the game state. Broken fields fall back to their default one by one: a save
 * with a bad currency still keeps the bought nodes.
 */
export function sanitizeSave(raw: unknown): SaveData {
  const source = isPlainObject(raw) ? raw : {};
  const meta = ownObject(source, 'meta') ?? {};
  const progress = sanitizeProgress(ownValue(source, 'progress'));

  return {
    schemaVersion: saveSchemaVersion,
    meta: {
      shards: readCurrency(ownValue(meta, 'shards'), saveDefaults.shards),
      memory: readCurrency(ownValue(meta, 'memory'), saveDefaults.memory),
      purchasedNodes: readNodeIds(ownValue(meta, 'purchasedNodes')),
    },
    echoes: sanitizeEchoes(ownValue(source, 'echoes')),
    hub: sanitizeHubState(ownValue(source, 'hub'), progress.characters),
    progress,
    settings: sanitizeAudioSettings(ownValue(source, 'settings')),
    effects: sanitizeEffectsSettings(ownValue(source, 'effects')),
    tutorial: sanitizeTutorialProgress(ownValue(source, 'tutorial')),
  };
}

/**
 * Run the migration chain from the document's version up to `targetVersion`.
 *
 * Returns the upgraded raw document or null when the save cannot be trusted:
 * not an object, no usable version, a version from the future, or a gap in the
 * chain. The result stays raw so the caller can sanitize it afterwards.
 */
export function runMigrations(
  raw: unknown,
  migrations: readonly SaveMigration[] = saveMigrations,
  targetVersion: number = saveSchemaVersion,
): Record<string, unknown> | null {
  if (!isPlainObject(raw)) {
    return null;
  }

  const declared = ownValue(raw, 'schemaVersion');

  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 0) {
    return null;
  }

  if (declared > targetVersion) {
    return null;
  }

  let current: Record<string, unknown> = raw;
  let version = declared;
  let steps = 0;

  while (version < targetVersion) {
    const step = migrations.find((candidate) => candidate.from === version);

    if (!step || step.to <= version) {
      return null;
    }

    const migrated = step.migrate(current);

    if (!isPlainObject(migrated)) {
      return null;
    }

    version = step.to;
    current = { ...migrated, schemaVersion: version };
    steps += 1;

    // A hostile or buggy chain must not loop forever.
    if (steps > saveLimits.maxMigrationSteps) {
      return null;
    }
  }

  return current;
}

/**
 * Turn a parsed document into the current save, applying migrations first.
 *
 * A save written by a newer build is rejected instead of being half-read: the
 * caller falls back to the backup slot, so opening an old tab cannot damage a
 * save produced by a newer one.
 */
export function migrateSave(
  raw: unknown,
  migrations: readonly SaveMigration[] = saveMigrations,
): SaveData | null {
  const migrated = runMigrations(raw, migrations, saveSchemaVersion);

  return migrated ? sanitizeSave(migrated) : null;
}

function parseSlot(raw: unknown, migrations: readonly SaveMigration[]): SaveData | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > saveLimits.maxRawLength) {
    return null;
  }

  try {
    return migrateSave(JSON.parse(raw), migrations);
  } catch {
    // Invalid JSON is exactly the garbage this layer exists for.
    return null;
  }
}

function readSlot(storage: SaveStorage, key: string): string | null {
  try {
    return storage.read(key);
  } catch {
    // Private mode, disabled cookies and quota errors all surface as throws.
    return null;
  }
}

/**
 * Load the save from the primary slot, then the backup slot, then defaults.
 *
 * Never throws: unreadable storage, corrupt JSON, a future schema version or a
 * broken migration chain all end in a playable state instead of a crash.
 */
export function loadSave(
  storage: SaveStorage,
  migrations: readonly SaveMigration[] = saveMigrations,
): SaveLoadResult {
  const primary = parseSlot(readSlot(storage, saveKeys.primary), migrations);

  if (primary) {
    return { save: primary, source: 'primary' };
  }

  const backup = parseSlot(readSlot(storage, saveKeys.backup), migrations);

  if (backup) {
    return { save: backup, source: 'backup' };
  }

  return { save: createDefaultSave(), source: 'default' };
}

/**
 * Persist a save to both slots and report whether the primary write succeeded.
 *
 * The document is sanitized again on the way out, so a bug elsewhere cannot
 * write garbage that the load path would later have to reject. Storage errors
 * are swallowed and reported through the return value: the backup write is
 * best-effort, the primary write is what makes the save readable next time.
 */
export function writeSave(storage: SaveStorage, save: SaveData): boolean {
  const payload = JSON.stringify(sanitizeSave(save));

  try {
    storage.write(saveKeys.backup, payload);
  } catch {
    // A missing backup only costs recovery, not the current save.
  }

  try {
    storage.write(saveKeys.primary, payload);

    return true;
  } catch {
    return false;
  }
}

/**
 * Wipe the profile: overwrite both slots with a default save.
 *
 * Used by the "reset profile" row on the settings screen. The caller checks the
 * result and only leaves the screen when the write succeeded, so a browser with
 * disabled storage never shows an empty profile that would come back after a
 * reload.
 */
export function resetSave(storage: SaveStorage): boolean {
  return writeSave(storage, createDefaultSave());
}
