import { achievementList } from '../data/achievements';
import type { AchievementDefinition, AchievementId } from '../data/achievements';
import { saveLimits } from '../data/save';
import type { SaveData } from '../data/save';
import type { WeaponId } from '../data/weapons';
import { isMutationId } from '../data/mutations';
import { sanitizeSave } from './save';

/**
 * Achievement payouts (task 4.6).
 *
 * The combat and rest scenes only hand over a run summary; this module decides
 * which achievements are earned, pays their Memory once and stores the ids. It
 * is pure: no storage, no clock, no DOM, and the input save is never mutated.
 *
 * `RecordAchievementsOptions.countRun` exists because the same check runs twice
 * per run: on the Staging Ground after a boss (so quitting there keeps the
 * achievement) and on the run-end screen. Only the latter counts the run.
 */

/** What a finished or checkpointed run achieved, in plain numbers. */
export interface RunSummary {
  /** Index of the room the run reached; 0-based. */
  readonly roomIndex: number;
  readonly bossesDefeated: number;
  readonly victory: boolean;
  readonly weaponIds: readonly WeaponId[];
  readonly upgradeIds: readonly string[];
  readonly shards: number;
  readonly withEcho: boolean;
  readonly resonance: boolean;
}

export interface RecordAchievementsOptions {
  /** Count this call as one finished run (only the run-end screen does). */
  readonly countRun?: boolean;
}

export interface AchievementPayout {
  /** A fresh, sanitized document; the input is never mutated. */
  readonly save: SaveData;
  /** Definitions unlocked by this call, in registry order. */
  readonly unlocked: readonly AchievementDefinition[];
  /** Memory actually added (may be zero at the currency cap). */
  readonly memoryGained: number;
  readonly changed: boolean;
}

function clampInteger(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, Math.floor(value)));
}

function weaponCount(summary: RunSummary): number {
  return Array.isArray(summary.weaponIds) ? summary.weaponIds.length : 0;
}

function upgradeCount(summary: RunSummary): number {
  return Array.isArray(summary.upgradeIds) ? summary.upgradeIds.length : 0;
}

function mutationCount(summary: RunSummary): number {
  if (!Array.isArray(summary.upgradeIds)) {
    return 0;
  }

  return summary.upgradeIds.filter((id) => typeof id === 'string' && isMutationId(id)).length;
}

/**
 * True when one achievement's condition holds for this run.
 *
 * `runs` is the value after the current run has been counted, so a fresh save
 * reaches `1` on its first payout.
 */
export function achievementMet(
  definition: AchievementDefinition,
  summary: RunSummary,
  runs: number,
): boolean {
  const condition = definition.condition;

  switch (condition.kind) {
    case 'runs':
      return runs >= condition.count;
    case 'bossesDefeated':
      return clampInteger(summary.bossesDefeated, 0, 99) >= condition.count;
    case 'roomReached':
      return clampInteger(summary.roomIndex, 0, 99) >= condition.roomIndex;
    case 'victory':
      return summary.victory === true;
    case 'weapons':
      return weaponCount(summary) >= condition.count;
    case 'upgrades':
      return upgradeCount(summary) >= condition.count;
    case 'mutations':
      return mutationCount(summary) >= condition.count;
    case 'withEcho':
      return summary.withEcho === true;
    case 'resonance':
      return summary.resonance === true;
    case 'shards':
      return clampInteger(summary.shards, 0, saveLimits.maxCurrency) >= condition.count;
    default:
      return false;
  }
}

/** Achievements the save already owns, in registry order. */
export function unlockedAchievements(save: SaveData): AchievementDefinition[] {
  const owned = new Set<AchievementId>(
    Array.isArray(save.progress?.achievements)
      ? (save.progress.achievements as AchievementId[])
      : [],
  );

  return achievementList.filter((definition) => owned.has(definition.id));
}

/**
 * Pay every newly earned achievement and optionally count the run.
 *
 * Repeating the same summary is safe: owned ids are skipped and Memory is paid
 * only for the difference. A save at the currency cap keeps the achievement but
 * reports zero Memory, exactly like the boss payout.
 */
export function recordAchievements(
  save: SaveData,
  summary: RunSummary,
  options: RecordAchievementsOptions = {},
): AchievementPayout {
  const clean = sanitizeSave(save);
  const countRun = options.countRun === true;
  const runs = clampInteger(clean.progress.runs + (countRun ? 1 : 0), 0, saveLimits.maxCurrency);
  const owned = new Set(clean.progress.achievements);
  const unlocked = achievementList.filter(
    (definition) => !owned.has(definition.id) && achievementMet(definition, summary, runs),
  );
  const changed = unlocked.length > 0 || runs !== clean.progress.runs;

  if (!changed) {
    return { save: clean, unlocked: [], memoryGained: 0, changed: false };
  }

  const pendingMemory = unlocked.reduce(
    (total, definition) => total + Math.max(0, Math.floor(definition.memory)),
    0,
  );
  const memory = clampInteger(clean.meta.memory + pendingMemory, 0, saveLimits.maxCurrency);
  const achievements = [...clean.progress.achievements, ...unlocked.map((entry) => entry.id)];

  return {
    save: {
      ...clean,
      meta: { ...clean.meta, memory },
      progress: { ...clean.progress, achievements, runs },
    },
    unlocked,
    memoryGained: memory - clean.meta.memory,
    changed: true,
  };
}
