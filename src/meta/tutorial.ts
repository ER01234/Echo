import type { SaveData } from '../data/save';
import { saveLimits } from '../data/save';
import { isTutorialHintId } from '../data/tutorial';
import type { TutorialHintId, TutorialProgress } from '../data/tutorial';
import type { SaveStorage } from './save';
import { writeSave } from './save';

/**
 * Tutorial progress stored in the save document (task 5.3).
 *
 * The hints are shown once per profile, so the scene records every hint the
 * moment it appears. Keeping this in the save (schema v9) means a player who
 * abandons a run after seeing two hints still gets only the third one next
 * time, instead of the whole tutorial again.
 *
 * Pure module apart from `persistTutorialHint`, which takes the storage as an
 * argument; the browser adapter stays in `storage.ts`.
 */

export interface TutorialWrite {
  readonly save: SaveData;
  /** False only when the storage rejected the write. */
  readonly written: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rebuild the seen list from stored data.
 *
 * Only ids this build knows survive, duplicates are dropped and the list is cut
 * to `maxTutorialHints`; a hand-edited or future payload therefore cannot grow
 * the document or hide a hint forever behind an unknown id.
 */
export function sanitizeTutorialProgress(raw: unknown): TutorialProgress {
  const source = isPlainObject(raw) ? raw : {};
  const listed = Object.hasOwn(source, 'seen') ? source.seen : undefined;
  const seen: TutorialHintId[] = [];

  if (Array.isArray(listed)) {
    for (const item of listed) {
      if (seen.length >= saveLimits.maxTutorialHints) {
        break;
      }

      if (isTutorialHintId(item) && !seen.includes(item)) {
        seen.push(item);
      }
    }
  }

  return { seen };
}

/**
 * Add one hint id to the profile.
 *
 * Returns the input object unchanged when there is nothing to record, which
 * lets the caller skip a pointless storage write.
 */
export function markTutorialSeen(save: SaveData, id: TutorialHintId): SaveData {
  if (!isTutorialHintId(id) || save.tutorial.seen.includes(id)) {
    return save;
  }

  const tutorial = sanitizeTutorialProgress({ seen: [...save.tutorial.seen, id] });

  return { ...save, tutorial };
}

/**
 * Record a shown hint and persist the save.
 *
 * A failed write is reported, not thrown: the hint itself already appeared and
 * a private-mode browser must not break the run. The next successful write
 * carries the id along, because it is stored on the in-memory document too.
 */
export function persistTutorialHint(
  storage: SaveStorage,
  save: SaveData,
  id: TutorialHintId,
): TutorialWrite {
  const updated = markTutorialSeen(save, id);

  if (updated === save) {
    return { save, written: true };
  }

  return { save: updated, written: writeSave(storage, updated) };
}
