import { defaultCharacterId, isCharacterId } from '../data/characters';
import type { CharacterId } from '../data/characters';
import type { EchoSnapshot } from '../data/echo';
import type { SaveData } from '../data/save';
import { sanitizeEchoes, selectEcho } from './echo';
import { isCharacterUnlocked } from './progress';

/**
 * Hub selection (task 3.6).
 *
 * docs/02 section 6: the player picks one Echo in the hub before a run, or goes
 * without. The save stores that choice (`SaveHubState`), the hub renders it and
 * `GameScene` spawns exactly what this module resolves, so a reload keeps the
 * pick. The module is pure: no storage, no DOM, no clock.
 */

/** A character plus the Echo that joins the next run (null = no Echo). */
export interface HubSelection {
  readonly characterId: CharacterId;
  readonly echo: EchoSnapshot | null;
}

/** What the hub writes when the player starts a run. */
export interface HubChoice {
  readonly characterId: CharacterId;
  /** `createdAt` of the chosen Echo, null for "no Echo". */
  readonly echoCreatedAt: number | null;
}

function findEcho(
  echoes: readonly EchoSnapshot[],
  selectedEchoAt: number | null,
): EchoSnapshot | null {
  if (selectedEchoAt === null) {
    return null;
  }

  return echoes.find((echo) => echo.createdAt === selectedEchoAt) ?? null;
}

/**
 * Resolve what the next run starts with.
 *
 * Order of preference: a deliberate "no Echo", the saved timestamp when the
 * snapshot is still stored, the strongest stored Echo (a fresh save, or a pick
 * that was evicted since), and finally no Echo at all. The character is always
 * one the player has unlocked, so an old or edited save cannot smuggle in a
 * locked one.
 */
export function resolveHubSelection(save: SaveData): HubSelection {
  const store = sanitizeEchoes(save.echoes);
  const requested = save.hub?.characterId;
  const characterId =
    isCharacterId(requested) && isCharacterUnlocked(save, requested)
      ? requested
      : defaultCharacterId;

  if (save.hub?.noEcho === true) {
    return { characterId, echo: null };
  }

  const saved = findEcho(store, save.hub?.selectedEchoAt ?? null);

  return { characterId, echo: saved ?? selectEcho(store) };
}

/**
 * Remember the hub choice in the saved data.
 *
 * The result is a new document; the input is never mutated. `writeSave`
 * sanitizes it again on the way out, so a bad or still-locked character id
 * cannot reach the slot from here. Launching with no Echo is stored as a
 * deliberate choice, so the hub shows it as selected after a reload instead of
 * falling back to the automatic pick.
 */
export function rememberHubSelection(save: SaveData, choice: HubChoice): SaveData {
  const characterId = isCharacterUnlocked(save, choice.characterId)
    ? choice.characterId
    : defaultCharacterId;

  return {
    ...save,
    hub: {
      ...save.hub,
      characterId,
      selectedEchoAt: choice.echoCreatedAt,
      noEcho: choice.echoCreatedAt === null,
    },
  };
}
