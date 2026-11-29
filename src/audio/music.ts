import type { MusicTrackDefinition } from '../data/music';
import { arpeggioFrequency, chordVoicing } from './music-pattern';

/**
 * Minimal procedural music director (task 4.1b).
 *
 * The project has no audio files, so a track is synthesised from two detuned pad
 * oscillators and a sparse triangle arpeggio. The director owns only the Web
 * Audio nodes it created and stops them on scene shutdown; it never touches
 * Phaser or the DOM, so the scene decides which track to play.
 *
 * If the context is missing or still suspended (autoplay policy), `startMusic`
 * returns null and the game simply stays silent instead of throwing.
 */

/** Handle with the operations a scene needs: change volume, stop and fade out. */
export interface MusicHandle {
  stop(): void;
  /** Apply the music volume (0..1) immediately, with a short ramp. */
  setVolume(volume: number): void;
}

const SCHEDULER_INTERVAL_MS = 200;
const LOOKAHEAD_SECONDS = 0.7;
const FADE_IN_SECONDS = 1.2;
const FADE_OUT_SECONDS = 0.35;
/** Exponential ramps cannot reach zero, so silence is a tiny non-zero gain. */
const SILENT_GAIN = 0.0001;
const PAD_GLIDE_SECONDS = 0.45;
const ARP_ATTACK_SECONDS = 0.02;
/** Volume changes from the settings screen ramp over this, seconds. */
const VOLUME_RAMP_SECONDS = 0.05;

function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) {
    return 0;
  }

  return Math.min(1, Math.max(0, volume));
}

function trackLevel(track: MusicTrackDefinition, volume: number): number {
  return Math.max(SILENT_GAIN, track.masterGain * clampVolume(volume));
}

function safeDisconnect(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // Already disconnected or the context is closed; nothing left to do.
  }
}

/**
 * Start a track on the given context.
 *
 * Scheduling uses a short look-ahead timer: every 200 ms the director queues
 * chords and arpeggio notes that fall inside the next 0.7 s, which keeps timing
 * stable even when the render loop stutters.
 */
export function startMusic(
  context: AudioContext | null,
  track: MusicTrackDefinition,
  volume = 1,
): MusicHandle | null {
  if (context === null || context.state !== 'running') {
    return null;
  }

  const start = context.currentTime;
  const master = context.createGain();
  let currentVolume = clampVolume(volume);

  master.gain.setValueAtTime(SILENT_GAIN, start);
  master.gain.exponentialRampToValueAtTime(
    trackLevel(track, currentVolume),
    start + FADE_IN_SECONDS,
  );
  master.connect(context.destination);

  const filter = context.createBiquadFilter();

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(track.filterHz, start);
  filter.Q.setValueAtTime(0.7, start);
  filter.connect(master);

  const padGain = context.createGain();

  padGain.gain.setValueAtTime(Math.max(SILENT_GAIN, track.padGain), start);
  padGain.connect(filter);

  const [firstPadNote, secondPadNote] = chordVoicing(track, 0);
  const padA = context.createOscillator();
  const padB = context.createOscillator();

  padA.type = 'sawtooth';
  padB.type = 'triangle';
  padA.frequency.setValueAtTime(firstPadNote, start);
  padB.frequency.setValueAtTime(secondPadNote, start);
  padA.detune.setValueAtTime(-track.detuneCents, start);
  padB.detune.setValueAtTime(track.detuneCents, start);
  padA.connect(padGain);
  padB.connect(padGain);
  padA.start(start);
  padB.start(start);

  let stopped = false;
  let chordIndex = 0;
  let nextChordAt = start + track.padSeconds;
  let arpStep = 0;
  let nextArpAt = start + track.arpSeconds;

  const voiceChord = (index: number, at: number): void => {
    const [first, second] = chordVoicing(track, index);

    padA.frequency.setTargetAtTime(first, at, PAD_GLIDE_SECONDS);
    padB.frequency.setTargetAtTime(second, at, PAD_GLIDE_SECONDS);
  };

  const scheduleArpeggioNote = (at: number): void => {
    const frequency = arpeggioFrequency(track, arpStep);

    arpStep += 1;

    if (frequency === null) {
      return;
    }

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const releaseAt = at + Math.max(0.1, track.arpSeconds * 0.9);

    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, at);
    envelope.gain.setValueAtTime(SILENT_GAIN, at);
    envelope.gain.exponentialRampToValueAtTime(
      Math.max(SILENT_GAIN, track.arpGain),
      at + ARP_ATTACK_SECONDS,
    );
    envelope.gain.exponentialRampToValueAtTime(SILENT_GAIN, releaseAt);

    oscillator.connect(envelope);
    envelope.connect(filter);
    oscillator.start(at);
    oscillator.stop(releaseAt + 0.02);
    oscillator.onended = () => {
      safeDisconnect(oscillator);
      safeDisconnect(envelope);
    };
  };

  const timer = setInterval(() => {
    if (stopped) {
      return;
    }

    const time = context.currentTime;

    while (nextChordAt < time + LOOKAHEAD_SECONDS) {
      chordIndex += 1;
      voiceChord(chordIndex, nextChordAt);
      nextChordAt += track.padSeconds;
    }

    while (nextArpAt < time + LOOKAHEAD_SECONDS) {
      scheduleArpeggioNote(nextArpAt);
      nextArpAt += track.arpSeconds;
    }
  }, SCHEDULER_INTERVAL_MS);

  const setVolume = (volume: number): void => {
    if (stopped) {
      return;
    }

    currentVolume = clampVolume(volume);

    const time = context.currentTime;

    master.gain.cancelScheduledValues(time);
    master.gain.setTargetAtTime(trackLevel(track, currentVolume), time, VOLUME_RAMP_SECONDS);
  };

  const stop = (): void => {
    if (stopped) {
      return;
    }

    stopped = true;
    clearInterval(timer);

    const time = context.currentTime;
    const padStopAt = time + FADE_OUT_SECONDS;

    master.gain.cancelScheduledValues(time);
    master.gain.setTargetAtTime(SILENT_GAIN, time, FADE_OUT_SECONDS / 3);

    try {
      padA.stop(padStopAt);
      padB.stop(padStopAt);
    } catch {
      // Already stopped by a closed context.
    }

    setTimeout(
      () => {
        safeDisconnect(padA);
        safeDisconnect(padB);
        safeDisconnect(padGain);
        safeDisconnect(filter);
        safeDisconnect(master);
      },
      FADE_OUT_SECONDS * 1000 + 100,
    );
  };

  return { stop, setVolume };
}
