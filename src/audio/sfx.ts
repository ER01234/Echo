import type { AudioSettings } from '../data/settings';
import { effectiveVolume } from '../data/settings';
import { sfxDefinitions, sfxMixConfig } from '../data/sfx';
import type { SfxDefinition, SfxId } from '../data/sfx';
import { normalizeSamples, zzfxConfig, zzfxSamples } from './zzfx';

/**
 * Web Audio mixer for the ZzFX effects (task 5.1).
 *
 * Recipes are rendered lazily into `AudioBuffer`s and cached per effect, so the
 * first shot pays for the synthesis and every later one only starts a source.
 * Three guards keep the mix clean and bounded:
 *
 * - per-effect minimum interval (a 150-enemy arena cannot machine-gun a sound),
 * - a hard cap of simultaneous voices,
 * - per-effect gain on top of a normalized buffer peak, with a compressor on
 *   the bus as the last line of defence.
 *
 * The module only needs the Web Audio API, never Phaser or the DOM, so tests can
 * drive it with a small fake context. A null context (no Web Audio, blocked
 * autoplay) produces a silent handle instead of throwing.
 */

export interface SfxHandle {
  /** Start one effect; returns false when muted, throttled or out of voices. */
  play(id: SfxId): boolean;
  /** Apply volume/mute immediately; called by the settings screen and the game. */
  setSettings(settings: AudioSettings): void;
  /** Stop every live voice and release the graph. */
  stop(): void;
  /** Voices currently playing, for tests and debug output. */
  readonly activeVoices: number;
}

/** Extra smoothing when the volume changes, seconds. */
const VOLUME_RAMP_SECONDS = 0.03;

export function createSfx(context: AudioContext | null, settings: AudioSettings): SfxHandle {
  if (context === null) {
    return createSilentHandle(settings);
  }

  let currentSettings = { ...settings };
  let stopped = false;

  const buffers = new Map<SfxId, AudioBuffer>();
  const lastPlayed = new Map<SfxId, number>();
  const voices = new Set<AudioBufferSourceNode>();

  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();

  limiter.threshold.setValueAtTime(-10, context.currentTime);
  limiter.knee.setValueAtTime(12, context.currentTime);
  limiter.ratio.setValueAtTime(12, context.currentTime);
  limiter.attack.setValueAtTime(0.002, context.currentTime);
  limiter.release.setValueAtTime(0.12, context.currentTime);

  master.gain.setValueAtTime(effectiveVolume(currentSettings, 'sfx'), context.currentTime);
  master.connect(limiter);
  limiter.connect(context.destination);

  const bufferFor = (definition: SfxDefinition): AudioBuffer | null => {
    const cached = buffers.get(definition.id);

    if (cached !== undefined) {
      return cached;
    }

    const samples = normalizeSamples(zzfxSamples(definition.params, zzfxConfig.sampleRate));

    if (samples.length === 0) {
      return null;
    }

    const buffer = context.createBuffer(1, samples.length, zzfxConfig.sampleRate);

    buffer.getChannelData(0).set(samples);
    buffers.set(definition.id, buffer);

    return buffer;
  };

  const play = (id: SfxId): boolean => {
    if (stopped) {
      return false;
    }

    const definition = sfxDefinitions[id];

    if (definition === undefined || effectiveVolume(currentSettings, 'sfx') <= 0) {
      return false;
    }

    const now = context.currentTime;
    const previous = lastPlayed.get(id);

    if (previous !== undefined && now - previous < definition.minIntervalMs / 1000) {
      return false;
    }

    if (voices.size >= sfxMixConfig.maxVoices) {
      return false;
    }

    let buffer: AudioBuffer | null;

    try {
      buffer = bufferFor(definition);
    } catch {
      // A closed or exhausted context must not break the game loop.
      return false;
    }

    if (buffer === null) {
      return false;
    }

    const source = context.createBufferSource();
    const voiceGain = context.createGain();

    source.buffer = buffer;
    voiceGain.gain.setValueAtTime(definition.gain * sfxMixConfig.mixGain, now);
    source.connect(voiceGain);
    voiceGain.connect(master);

    const release = (): void => {
      voices.delete(source);
      safeDisconnect(source);
      safeDisconnect(voiceGain);
    };

    source.onended = release;
    source.start(now);
    voices.add(source);
    lastPlayed.set(id, now);

    return true;
  };

  const setSettings = (next: AudioSettings): void => {
    currentSettings = { ...next };

    if (stopped) {
      return;
    }

    const target = effectiveVolume(currentSettings, 'sfx');

    master.gain.cancelScheduledValues(context.currentTime);
    master.gain.setTargetAtTime(target, context.currentTime, VOLUME_RAMP_SECONDS);
  };

  const stop = (): void => {
    if (stopped) {
      return;
    }

    stopped = true;

    for (const source of voices) {
      try {
        source.stop();
      } catch {
        // Already finished or never started; nothing to stop.
      }

      safeDisconnect(source);
    }

    voices.clear();
    buffers.clear();
    safeDisconnect(master);
    safeDisconnect(limiter);
  };

  return {
    play,
    setSettings,
    stop,
    get activeVoices(): number {
      return voices.size;
    },
  };
}

function createSilentHandle(_settings: AudioSettings): SfxHandle {
  return {
    play: () => false,
    setSettings: () => {
      // No audio graph exists; the game simply stays silent.
    },
    stop: () => {
      // Nothing to release.
    },
    get activeVoices(): number {
      return 0;
    },
  };
}

function safeDisconnect(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // Already disconnected or the context is closed.
  }
}
