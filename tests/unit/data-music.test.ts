import { describe, expect, it } from 'vitest';
import { startMusic } from '../../src/audio/music';
import {
  arpeggioFrequency,
  arpeggioStepsPerChord,
  chordVoicing,
  midiToFrequency,
} from '../../src/audio/music-pattern';
import { biomeOrder } from '../../src/data/biomes';
import { biomeMusicTrack, musicTrackIds, musicTracks } from '../../src/data/music';

describe('procedural music data', () => {
  it('ships a track for every biome and a separate boss theme', () => {
    expect(Object.keys(musicTracks).sort()).toEqual([...musicTrackIds].sort());
    expect(musicTrackIds).toContain('boss');

    for (const biomeId of biomeOrder) {
      expect(musicTrackIds).toContain(biomeMusicTrack(biomeId));
    }

    expect(biomeMusicTrack('ruins')).toBe('ruins');
    expect(biomeMusicTrack('mires')).toBe('mires');
  });

  it('keeps every track mixable within sane Web Audio ranges', () => {
    for (const track of Object.values(musicTracks)) {
      expect(track.rootMidi).toBeGreaterThanOrEqual(0);
      expect(track.rootMidi).toBeLessThanOrEqual(127);
      expect(track.chords.length).toBeGreaterThan(0);
      expect(track.arpeggio.length).toBeGreaterThan(0);
      expect(track.padSeconds).toBeGreaterThan(0);
      expect(track.arpSeconds).toBeGreaterThan(0);
      expect(track.filterHz).toBeGreaterThan(100);
      expect(track.filterHz).toBeLessThan(20_000);

      for (const gain of [track.padGain, track.arpGain, track.masterGain]) {
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThanOrEqual(1);
      }

      expect(track.detuneCents).toBeGreaterThanOrEqual(0);
      expect(track.detuneCents).toBeLessThanOrEqual(50);
    }
  });

  it('tunes A4 to 440 Hz and doubles one octave up', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 9);
    expect(midiToFrequency(81)).toBeCloseTo(880, 9);
    expect(midiToFrequency(57)).toBeCloseTo(220, 9);
    expect(midiToFrequency(60)).toBeCloseTo(261.6255653, 5);
  });

  it('voices the two lowest chord notes and wraps indexes', () => {
    const track = musicTracks.ruins;
    const chord = track.chords[0];
    const [first, second] = chordVoicing(track, 0);

    expect(first).toBeCloseTo(midiToFrequency(track.rootMidi + chord[0]), 9);
    expect(second).toBeCloseTo(midiToFrequency(track.rootMidi + (chord[1] ?? chord[0] + 7)), 9);
    expect(chordVoicing(track, track.chords.length)).toEqual(chordVoicing(track, 0));
    expect(arpeggioFrequency(track, track.arpeggio.length)).toBe(arpeggioFrequency(track, 0));
  });

  it('fits at least two arpeggio notes into every chord', () => {
    for (const track of Object.values(musicTracks)) {
      expect(arpeggioStepsPerChord(track)).toBeGreaterThanOrEqual(2);
    }
  });

  it('makes the boss theme denser than the ruins theme', () => {
    expect(musicTracks.boss.arpSeconds).toBeLessThan(musicTracks.ruins.arpSeconds);
    expect(musicTracks.boss.padSeconds).toBeLessThan(musicTracks.ruins.padSeconds);
  });

  it('stays silent instead of throwing without a running audio context', () => {
    expect(startMusic(null, musicTracks.ruins)).toBeNull();
    expect(
      startMusic({ state: 'suspended' } as unknown as AudioContext, musicTracks.boss),
    ).toBeNull();
  });
});
