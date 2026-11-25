import type { PaletteColor } from './palette';

/**
 * Playable characters (docs/02-game-design.md, section 8).
 *
 * Only the Chronicker is playable today; task 4.4 adds the other three, so the
 * roster is already listed with the approved names and abilities instead of
 * being invented later. The hub (task 3.6) shows the whole roster and greys out
 * the locked entries: the player sees what is coming without fake prices.
 */
export const characterIds = ['chronicler', 'pyromancer', 'necromancer', 'warden'] as const;

export type CharacterId = (typeof characterIds)[number];

export interface CharacterDefinition {
  readonly id: CharacterId;
  readonly name: string;
  /** Signature ability from docs/02 section 8. */
  readonly abilityName: string;
  /** One line for the hub card. */
  readonly description: string;
  /** Palette key for the card accent. */
  readonly color: PaletteColor;
  /** True when the character can be picked today (task 4.4 adds the rest). */
  readonly playable: boolean;
}

export const characterDefinitions = {
  chronicler: {
    id: 'chronicler',
    name: 'ХРОНИКЁР',
    abilityName: 'ПАУЗА',
    description: 'СБАЛАНСИРОВАН. ЗАМЕДЛЯЕТ ВРЕМЯ НА 3 С.',
    color: 'echo',
    playable: true,
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'ПИРОМАНКА',
    abilityName: 'ВСПЫШКА',
    description: 'СТАРТ С ОГНЁМ. БОЛЬШЕ ПАМЯТИ.',
    color: 'fire',
    playable: false,
  },
  necromancer: {
    id: 'necromancer',
    name: 'НЕКРОМАНТ',
    abilityName: 'ПОДНЯТЬ',
    description: 'СТАРТ С ПРИЗЫВОМ. ВРАГИ СТАНУТ СВОИМИ.',
    color: 'poison',
    playable: false,
  },
  warden: {
    id: 'warden',
    name: 'СТРАЖ',
    abilityName: 'БАСТИОН',
    description: 'ЩИТ И КОНТРОЛЬ ТОЛПЫ.',
    color: 'steel',
    playable: false,
  },
} as const satisfies Record<CharacterId, CharacterDefinition>;

/** The character every fresh save starts with (docs/02 section 8). */
export const defaultCharacterId: CharacterId = 'chronicler';

/** Roster order used by the hub. */
export const characterRoster: readonly CharacterDefinition[] = characterIds.map(
  (id) => characterDefinitions[id],
);

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && Object.hasOwn(characterDefinitions, value);
}

/** A character the hub may put into a run today. */
export function isPlayableCharacterId(value: unknown): value is CharacterId {
  return isCharacterId(value) && characterDefinitions[value].playable;
}

/** The saved character, or the default when it is unknown or still locked. */
export function playableCharacterOrDefault(value: unknown): CharacterId {
  return isPlayableCharacterId(value) ? value : defaultCharacterId;
}
