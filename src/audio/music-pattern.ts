import type { MusicTrackDefinition } from '../data/music';

/**
 * Pure note math for the procedural soundtrack.
 *
 * Keeping frequency and pattern calculation here means the Web Audio wiring only
 * schedules values it receives, and the musical data can be tested in Node
 * without an AudioContext.
 */

/** MIDI note of the A4 reference. */
export const A4_MIDI = 69;
/** Frequency of A4 in Hz. */
export const A4_FREQUENCY = 440;

function wrapIndex(index: number, length: number): number {
  if (length <= 0) {
    return 0;
  }

  return ((Math.floor(index) % length) + length) % length;
}

/** Equal-tempered frequency of a MIDI note. */
export function midiToFrequency(midi: number): number {
  return A4_FREQUENCY * 2 ** ((midi - A4_MIDI) / 12);
}

/**
 * The two pad notes of one chord, in Hz.
 *
 * A chord is stored as semitone offsets; the pads voice the two lowest notes,
 * so a one-note chord is padded with a fifth to keep the drone full.
 */
export function chordVoicing(
  track: MusicTrackDefinition,
  chordIndex: number,
): readonly [number, number] {
  const chord = track.chords[wrapIndex(chordIndex, track.chords.length)];
  const low = chord[0] ?? 0;
  const high = chord[1] ?? low + 7;

  return [midiToFrequency(track.rootMidi + low), midiToFrequency(track.rootMidi + high)];
}

/** Frequency of one arpeggio step, or null when the step is a rest. */
export function arpeggioFrequency(track: MusicTrackDefinition, step: number): number | null {
  const offset = track.arpeggio[wrapIndex(step, track.arpeggio.length)];

  return offset === null ? null : midiToFrequency(track.rootMidi + offset);
}

/** Arpeggio steps that fit into one pad chord, for docs and tests. */
export function arpeggioStepsPerChord(track: MusicTrackDefinition): number {
  return Math.max(1, Math.round(track.padSeconds / track.arpSeconds));
}
