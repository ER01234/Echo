import { defaultCharacterId, isCharacterId } from '../data/characters';
import type { CharacterId } from '../data/characters';
import { echoConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import { playerLimits } from '../data/player';
import { depthNumerals } from '../data/run-end';
import { combatTags } from '../data/tags';
import { upgradeDefinitions } from '../data/upgrades';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { emptyTagCounts } from '../sim/tags';
import type { TagCounts } from '../sim/tags';
import { createEchoPreview } from './echo-preview';

/**
 * Echo snapshots and the three-slot store (task 3.3).
 *
 * The module is pure: creation takes `createdAt` from the caller and nothing
 * here touches storage, the clock or the DOM. `meta/save.ts` owns the document
 * and `render/RunEndScene.ts` supplies the run data.
 */

/** Everything the finished run contributes to its Echo. */
export interface EchoSnapshotInput {
  readonly weaponIds: readonly WeaponId[];
  readonly upgradeIds: readonly string[];
  readonly tags: TagCounts;
  /** Room index the run reached. */
  readonly depthIndex: number;
  readonly createdAt: number;
  /** Character id; defaults to the only shipped character. */
  readonly character?: CharacterId;
}

export interface EchoStoreResult {
  /** The store after the insert, in slot order (oldest first). */
  readonly echoes: readonly EchoSnapshot[];
  readonly stored: boolean;
  /** The snapshot pushed out by the new one, when the store was full. */
  readonly evicted: EchoSnapshot | null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ownValue(source: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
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

function isKnownWeaponId(value: unknown): value is WeaponId {
  return typeof value === 'string' && Object.hasOwn(weaponDefinitions, value);
}

function isKnownUpgradeId(value: string): boolean {
  return Object.hasOwn(upgradeDefinitions, value);
}

function sanitizeWeapons(value: unknown): WeaponId[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const weapons: WeaponId[] = [];

  for (const item of value) {
    if (weapons.length >= playerLimits.maxWeapons) {
      break;
    }

    if (!isKnownWeaponId(item) || weapons.includes(item)) {
      continue;
    }

    weapons.push(item);
  }

  return weapons;
}

function sanitizeUpgrades(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const upgrades: string[] = [];

  for (const item of value) {
    if (upgrades.length >= echoConfig.maxUpgrades) {
      break;
    }

    if (typeof item !== 'string') {
      continue;
    }

    const id = item.trim();

    if (id.length === 0 || !isKnownUpgradeId(id) || upgrades.includes(id)) {
      continue;
    }

    upgrades.push(id);
  }

  return upgrades;
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(echoConfig.maxTagCount, Math.max(0, Math.floor(value)));
}

function sanitizeTags(value: unknown): TagCounts {
  const tags = emptyTagCounts();

  if (isPlainObject(value)) {
    for (const tag of combatTags) {
      tags[tag] = sanitizeCount(ownValue(value, tag));
    }
  }

  return Object.freeze(tags);
}

function sanitizeDepth(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(depthNumerals.length - 1, Math.max(0, Math.floor(value)));
}

function sanitizeTimestamp(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.floor(value);
}

function sanitizeName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }

  const name = value.trim();

  if (name.length === 0 || hasControlCharacter(name)) {
    return fallback;
  }

  return name.slice(0, echoConfig.maxNameLength);
}

function sanitizeCharacter(value: unknown): CharacterId {
  if (isCharacterId(value)) {
    return value;
  }

  if (typeof value !== 'string') {
    return defaultCharacterId;
  }

  const id = value.trim();

  return isCharacterId(id) ? id : defaultCharacterId;
}

function echoName(weapons: readonly WeaponId[], tags: TagCounts, depthReached: number): string {
  return createEchoPreview({ weaponIds: weapons, tags, depthIndex: depthReached }).name;
}

/**
 * Snapshot the build of a finished run.
 *
 * Weapons and upgrades are validated against the content registries, tag counts
 * are clamped and the name reuses the preview rules from task 3.2, so the name
 * shown during the birth animation is exactly the stored one.
 */
export function createEchoSnapshot(input: EchoSnapshotInput): EchoSnapshot {
  const weapons = sanitizeWeapons(input.weaponIds);
  const tags = sanitizeTags(input.tags);
  const depthReached = sanitizeDepth(input.depthIndex);

  return {
    character: sanitizeCharacter(input.character ?? defaultCharacterId),
    weapons,
    upgrades: sanitizeUpgrades(input.upgradeIds),
    tags,
    depthReached,
    createdAt: sanitizeTimestamp(input.createdAt),
    name: echoName(weapons, tags, depthReached),
  };
}

/**
 * Turn one stored value back into a snapshot.
 *
 * Returns null for entries that cannot be Echoes at all: not an object, or no
 * usable `depthReached`. Everything else is repaired field by field, so a save
 * written by an older build keeps its Echoes even if a name or a weapon id is
 * broken.
 */
export function sanitizeEchoSnapshot(raw: unknown): EchoSnapshot | null {
  if (!isPlainObject(raw)) {
    return null;
  }

  const depth = ownValue(raw, 'depthReached');

  if (typeof depth !== 'number' || !Number.isFinite(depth)) {
    return null;
  }

  const weapons = sanitizeWeapons(ownValue(raw, 'weapons'));
  const tags = sanitizeTags(ownValue(raw, 'tags'));
  const depthReached = sanitizeDepth(depth);

  return {
    character: sanitizeCharacter(ownValue(raw, 'character')),
    weapons,
    upgrades: sanitizeUpgrades(ownValue(raw, 'upgrades')),
    tags,
    depthReached,
    createdAt: sanitizeTimestamp(ownValue(raw, 'createdAt')),
    name: sanitizeName(ownValue(raw, 'name'), echoName(weapons, tags, depthReached)),
  };
}

/** Sanitize the whole store, keeping at most the shipped number of slots. */
export function sanitizeEchoes(raw: unknown): EchoSnapshot[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const echoes: EchoSnapshot[] = [];

  for (const item of raw) {
    if (echoes.length >= echoConfig.maxSlots) {
      break;
    }

    const echo = sanitizeEchoSnapshot(item);

    if (echo !== null) {
      echoes.push(echo);
    }
  }

  return echoes;
}

/**
 * Pick the Echo that joins the next run.
 *
 * The hub (task 3.6) will let the player choose one or go without; until then
 * the strongest stored Echo by `depthReached` is used, and a tie goes to the
 * newer memory. An empty store means the run starts without a ghost.
 */
export function selectEcho(echoes: readonly EchoSnapshot[]): EchoSnapshot | null {
  const store = sanitizeEchoes(echoes);
  let best: EchoSnapshot | null = null;

  for (const echo of store) {
    if (best === null || echo.depthReached > best.depthReached) {
      best = echo;
      continue;
    }

    if (echo.depthReached === best.depthReached && echo.createdAt > best.createdAt) {
      best = echo;
    }
  }

  return best;
}

/** True when `candidate` ranks below `other`; ties lean towards the new Echo. */
function isWeaker(candidate: EchoSnapshot, other: EchoSnapshot): boolean {
  if (candidate.depthReached !== other.depthReached) {
    return candidate.depthReached < other.depthReached;
  }

  return candidate.createdAt < other.createdAt;
}

/**
 * Insert a snapshot into the store.
 *
 * docs/02 section 6 only says that extras displace the weakest Echo, so the
 * store keeps the three strongest by `depthReached`; at equal depth the newer
 * snapshot wins. A run that is weaker than everything already stored leaves the
 * store untouched and reports `stored: false`, which the run-end screen shows.
 */
export function addEcho(
  echoes: readonly EchoSnapshot[],
  snapshot: EchoSnapshot,
  maxSlots: number = echoConfig.maxSlots,
): EchoStoreResult {
  const slots = Number.isFinite(maxSlots) ? Math.max(0, Math.floor(maxSlots)) : echoConfig.maxSlots;
  const current = sanitizeEchoes(echoes).slice(0, slots);

  if (slots === 0) {
    return { echoes: [], stored: false, evicted: null };
  }

  if (current.length < slots) {
    return { echoes: [...current, snapshot], stored: true, evicted: null };
  }

  let weakestIndex = 0;

  for (let index = 1; index < current.length; index += 1) {
    if (isWeaker(current[index], current[weakestIndex])) {
      weakestIndex = index;
    }
  }

  const weakest = current[weakestIndex];

  if (isWeaker(snapshot, weakest)) {
    return { echoes: current, stored: false, evicted: null };
  }

  const remaining = current.filter((_, index) => index !== weakestIndex);

  return { echoes: [...remaining, snapshot], stored: true, evicted: weakest };
}
