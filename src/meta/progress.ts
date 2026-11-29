import { characterRoster, defaultCharacterId, isCharacterId } from '../data/characters';
import type { CharacterDefinition, CharacterId } from '../data/characters';
import { isBossId } from '../data/enemies';
import type { EnemyId } from '../data/enemies';
import { saveLimits } from '../data/save';
import type { SaveData } from '../data/save';
import { sanitizeSave } from './save';

/**
 * Permanent unlock progress (task 4.4).
 *
 * docs/02 section 8 opens the Necromancer after the first boss and the Warden
 * after the second; the Pyromancer is bought with Memory. This module is the
 * only place that changes those lists, so the hub, the run and the save layer
 * always agree. Everything is pure: no storage, no clock, no DOM.
 */

export type PurchaseFailure = 'already-unlocked' | 'not-for-sale' | 'not-enough-memory';

export interface PurchaseResult {
  readonly save: SaveData;
  readonly purchased: boolean;
  readonly reason: PurchaseFailure | 'bought';
}

export interface BossProgressResult {
  readonly save: SaveData;
  /** Memory added by this call: one for the first kill of a boss, else zero. */
  readonly memoryGained: number;
  /** Characters unlocked by this call, in roster order. */
  readonly unlocked: readonly CharacterId[];
  readonly changed: boolean;
}

/** True when the player may put this character into a run today. */
export function isCharacterUnlocked(save: SaveData, id: CharacterId): boolean {
  const characters = save.progress?.characters;

  if (id === defaultCharacterId) {
    return true;
  }

  return Array.isArray(characters) && characters.includes(id);
}

/** Roster entries the player can actually select. */
export function unlockedCharacters(save: SaveData): CharacterDefinition[] {
  return characterRoster.filter((definition) => isCharacterUnlocked(save, definition.id));
}

/** Memory price of a for-sale character, or null when it is not bought. */
export function characterPrice(id: CharacterId): number | null {
  const unlock = characterRoster.find((definition) => definition.id === id)?.unlock;

  return unlock?.kind === 'memory' ? unlock.cost : null;
}

/**
 * Record a boss kill.
 *
 * The first kill of each boss pays one Memory and unlocks the character tied to
 * that boss. Repeated calls for the same boss are safe: the reward is paid once
 * and the result simply reports no change. Called the moment the boss dies, so
 * abandoning the run at the Staging Ground still keeps the unlock.
 */
export function recordBossDefeat(save: SaveData, bossId: string): BossProgressResult {
  const clean = sanitizeSave(save);

  if (!isBossId(bossId)) {
    return { save: clean, memoryGained: 0, unlocked: [], changed: false };
  }

  const firstKill = !clean.progress.bosses.includes(bossId);
  const bosses = firstKill ? [...clean.progress.bosses, bossId] : clean.progress.bosses;
  const characters = [...clean.progress.characters];
  const unlocked: CharacterId[] = [];

  for (const definition of characterRoster) {
    const unlock = definition.unlock;

    if (unlock.kind !== 'boss' || unlock.bossId !== bossId) {
      continue;
    }

    if (!characters.includes(definition.id)) {
      characters.push(definition.id);
      unlocked.push(definition.id);
    }
  }

  const memory = firstKill
    ? Math.min(saveLimits.maxCurrency, clean.meta.memory + 1)
    : clean.meta.memory;
  const changed = firstKill || unlocked.length > 0;

  return {
    save: {
      ...clean,
      meta: { ...clean.meta, memory },
      progress: { ...clean.progress, characters, bosses },
    },
    memoryGained: firstKill && memory > clean.meta.memory ? 1 : 0,
    unlocked,
    changed,
  };
}

/**
 * Buy a Memory character.
 *
 * Only entries whose unlock is `{ kind: 'memory' }` can be bought. The result
 * carries a fresh save even on failure, so callers can write the sanitized
 * document without branching.
 */
export function purchaseCharacter(save: SaveData, id: CharacterId): PurchaseResult {
  const clean = sanitizeSave(save);

  if (!isCharacterId(id)) {
    return { save: clean, purchased: false, reason: 'not-for-sale' };
  }

  if (isCharacterUnlocked(clean, id)) {
    return { save: clean, purchased: false, reason: 'already-unlocked' };
  }

  const price = characterPrice(id);

  if (price === null) {
    return { save: clean, purchased: false, reason: 'not-for-sale' };
  }

  if (clean.meta.memory < price) {
    return { save: clean, purchased: false, reason: 'not-enough-memory' };
  }

  return {
    save: {
      ...clean,
      meta: { ...clean.meta, memory: clean.meta.memory - price },
      progress: {
        ...clean.progress,
        characters: [...clean.progress.characters, id],
      },
    },
    purchased: true,
    reason: 'bought',
  };
}

/** Boss that unlocks this character, or null when the unlock is not a kill. */
export function characterBossRequirement(id: CharacterId): EnemyId | null {
  const unlock = characterRoster.find((definition) => definition.id === id)?.unlock;

  return unlock?.kind === 'boss' ? unlock.bossId : null;
}
