import type { BiomeId } from './biomes';

/**
 * Procedural music definitions (task 4.1b).
 *
 * The game ships no audio files: a track is a small recipe that the Web Audio
 * director turns into two detuned pad oscillators plus a sparse arpeggio. The
 * numbers live here so a track can be retuned without touching synthesis code,
 * and volume/mix settings from task 5.1 can scale these gains.
 *
 * Chord and arpeggio notes are semitone offsets from `rootMidi`, which keeps the
 * data readable: `0` is the root, `7` is a fifth, `12` is an octave.
 */
export const musicTrackIds = ['ruins', 'mires', 'spire', 'boss'] as const;

export type MusicTrackId = (typeof musicTrackIds)[number];

export interface MusicTrackDefinition {
  readonly id: MusicTrackId;
  /** Short internal name, useful in debug output. */
  readonly title: string;
  /** MIDI note of the pad root. */
  readonly rootMidi: number;
  /**
   * Chord progression, one chord per pad change. Each chord is a list of
   * semitone offsets; only the two lowest notes are voiced by the pads.
   */
  readonly chords: readonly (readonly number[])[];
  /** Arpeggio steps as semitone offsets; `null` is a rest. */
  readonly arpeggio: readonly (number | null)[];
  /** Seconds one pad chord is held. */
  readonly padSeconds: number;
  /** Seconds between arpeggio notes. */
  readonly arpSeconds: number;
  /** Low-pass cutoff of the whole track, Hz. */
  readonly filterHz: number;
  /** Pad level relative to the track output. */
  readonly padGain: number;
  /** Single arpeggio note level relative to the track output. */
  readonly arpGain: number;
  /** Track level at the game output. */
  readonly masterGain: number;
  /** Detune between the two pad oscillators, cents. */
  readonly detuneCents: number;
}

export const musicTracks = {
  ruins: {
    id: 'ruins',
    title: 'Руины',
    rootMidi: 45,
    chords: [
      [0, 7, 12],
      [0, 5, 10],
      [-2, 5, 12],
      [-4, 3, 10],
    ],
    arpeggio: [12, 15, 19, 24, 19, 15],
    padSeconds: 4.2,
    arpSeconds: 0.55,
    filterHz: 1100,
    padGain: 0.035,
    arpGain: 0.03,
    masterGain: 0.5,
    detuneCents: 7,
  },
  mires: {
    id: 'mires',
    title: 'Топи',
    rootMidi: 43,
    chords: [
      [0, 6, 12],
      [0, 1, 7],
      [-2, 5, 10],
      [-4, 1, 7],
    ],
    arpeggio: [12, 13, 18, 19, 18, 13],
    padSeconds: 5,
    arpSeconds: 0.7,
    filterHz: 760,
    padGain: 0.04,
    arpGain: 0.028,
    masterGain: 0.5,
    detuneCents: 9,
  },
  spire: {
    id: 'spire',
    title: 'Шпиль',
    rootMidi: 40,
    chords: [
      [0, 7, 12],
      [0, 8, 15],
      [-1, 6, 12],
      [-3, 4, 11],
    ],
    arpeggio: [12, 19, 24, 19, 15, 24, 12, 19],
    padSeconds: 3.8,
    arpSeconds: 0.4,
    filterHz: 1500,
    padGain: 0.038,
    arpGain: 0.032,
    masterGain: 0.5,
    detuneCents: 10,
  },
  boss: {
    id: 'boss',
    title: 'Босс',
    rootMidi: 38,
    chords: [
      [0, 6, 12],
      [1, 7, 13],
      [0, 6, 11],
      [-1, 5, 10],
    ],
    arpeggio: [12, 18, 13, 19, 12, 18, 13, 6],
    padSeconds: 3.2,
    arpSeconds: 0.32,
    filterHz: 1400,
    padGain: 0.04,
    arpGain: 0.035,
    masterGain: 0.5,
    detuneCents: 12,
  },
} as const satisfies Record<MusicTrackId, MusicTrackDefinition>;

/** Track a biome plays while it is not a boss arena. */
export function biomeMusicTrack(biomeId: BiomeId): MusicTrackId {
  if (biomeId === 'mires') {
    return 'mires';
  }

  if (biomeId === 'spire') {
    return 'spire';
  }

  return 'ruins';
}
