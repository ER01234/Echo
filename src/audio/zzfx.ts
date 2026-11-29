/*
 * ZzFX - Zuper Zmall Zound Zynth v1.4.0 sample generator.
 *
 * Vendored from https://github.com/KilledByAPixel/ZzFX (task 5.1). Only the pure
 * waveform part of `ZZFX.buildSamples` is kept: it receives the 21 ZzFX
 * parameters plus a sample rate and returns a Float32Array, so unit tests can
 * render sounds in Node without Web Audio. Playback lives in `audio/sfx.ts`.
 *
 * Changes from upstream: no `AudioContext` is created here, randomness uses the
 * standard `Math.random` (audio only, never the simulation), the output is
 * normalized to a fixed peak so mixing gains stay predictable, and the code is
 * typed for this project.
 *
 * ZzFX MIT License
 *
 * Copyright (c) 2019 - Frank Force
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export const zzfxConfig = {
  /** Sounds are generated once at this rate and resampled by the audio graph. */
  sampleRate: 44_100,
  /** Every buffer is normalized to this peak before the per-effect gain. */
  normalizedPeak: 0.9,
} as const;

/** The 21 ZzFX parameters, in the upstream order. */
export type ZzfxParameters = readonly number[];

/**
 * Oscillator shape of ZzFX (parameter `shape`), split out of the sample loop.
 *
 * 0 sine, 1 triangle, 2 saw, 3 tan, 4 noise-ish, 5 square with duty cycle.
 */
function waveform(shape: number, shapeCurve: number, t: number): number {
  const twoPi = Math.PI * 2;

  if (shape > 4) {
    return (t / twoPi) % 1 < shapeCurve / 2 ? 1 : -1;
  }

  if (shape > 3) {
    return Math.sin(t ** 3);
  }

  if (shape > 2) {
    return Math.max(Math.min(Math.tan(t), 1), -1);
  }

  if (shape > 1) {
    return 1 - (((2 * t) / twoPi) % 2);
  }

  if (shape > 0) {
    return 1 - 4 * Math.abs(Math.round(t / twoPi) - t / twoPi);
  }

  return Math.sin(t);
}

/**
 * Render one ZzFX sound to mono samples at the given sample rate.
 *
 * The parameter order matches ZzFX v1.4.0:
 * volume, randomness, frequency, attack, sustain, release, shape, shapeCurve,
 * slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation,
 * bitCrush, delay, sustainVolume, decay, tremolo, filter.
 */
export function zzfxSamples(
  parameters: ZzfxParameters,
  sampleRate: number = zzfxConfig.sampleRate,
): Float32Array {
  const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : zzfxConfig.sampleRate;

  // Immutable parameters.
  const volume = parameters[0] ?? 1;
  const randomness = parameters[1] ?? 0.05;
  const shape = parameters[6] ?? 0;
  const shapeCurve = parameters[7] ?? 1;
  const noise = parameters[13] ?? 0;
  const bitCrush = parameters[15] ?? 0;
  const sustainVolume = parameters[17] ?? 1;
  const tremolo = parameters[19] ?? 0;
  const filter = parameters[20] ?? 0;

  // Parameters the generator mutates while rendering.
  let frequency = parameters[2] ?? 220;
  let attack = parameters[3] ?? 0;
  let sustain = parameters[4] ?? 0;
  let release = parameters[5] ?? 0.1;
  let slide = parameters[8] ?? 0;
  let deltaSlide = parameters[9] ?? 0;
  let pitchJump = parameters[10] ?? 0;
  let pitchJumpTime = parameters[11] ?? 0;
  let repeatTime = parameters[12] ?? 0;
  let modulation = parameters[14] ?? 0;
  let delay = parameters[16] ?? 0;
  let decay = parameters[18] ?? 0;

  const twoPi = Math.PI * 2;
  const abs = Math.abs;
  const sign = (value: number): number => (value < 0 ? -1 : 1);
  /** Delay feedback divides by volume; zero volume must not produce NaN. */
  const safeVolume = volume > 0 ? volume : 1;

  slide *= (500 * twoPi) / rate / rate;

  const startSlide = slide;

  frequency *= ((1 + randomness * 2 * Math.random() - randomness) * twoPi) / rate;

  let startFrequency = frequency;
  let modOffset = 0;
  let repeat = 0;
  let crush = 0;
  let jump = 1;
  let t = 0;
  let i = 0;
  let s = 0;
  let f = 0;

  const quality = 2;
  const w = (twoPi * abs(filter) * 2) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / 2 / quality;
  const a0 = 1 + alpha;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const b0 = (1 + sign(filter) * cos) / 2 / a0;
  const b1 = -(sign(filter) + cos) / a0;
  const b2 = b0;
  let x2 = 0;
  let x1 = 0;
  let y2 = 0;
  let y1 = 0;

  // Prevent a pop when the attack is zero, exactly like upstream.
  const minAttack = 9;

  attack = attack * rate || minAttack;
  decay *= rate;
  sustain *= rate;
  release *= rate;
  delay *= rate;
  deltaSlide *= (500 * twoPi) / rate ** 3;
  modulation *= twoPi / rate;
  pitchJump *= twoPi / rate;
  pitchJumpTime *= rate;
  repeatTime = (repeatTime * rate) | 0;

  const length = (attack + decay + sustain + release + delay) | 0;
  const buffer = new Float32Array(length > 0 ? length : 0);

  for (; i < length; buffer[i++] = s * volume) {
    if (!(++crush % ((bitCrush * 100) | 0))) {
      s = waveform(shape, shapeCurve, t);

      s =
        (repeatTime ? 1 - tremolo + tremolo * Math.sin((twoPi * i) / repeatTime) : 1) *
        (shape > 4 ? s : sign(s) * abs(s) ** shapeCurve) *
        (i < attack
          ? i / attack // attack
          : i < attack + decay // decay
            ? 1 - ((i - attack) / decay) * (1 - sustainVolume)
            : i < attack + decay + sustain // sustain
              ? sustainVolume
              : i < length - delay // release
                ? ((length - i - delay) / release) * sustainVolume
                : 0); // post release

      s = delay
        ? s / 2 +
          (delay > i
            ? 0
            : ((i < length - delay ? 1 : (length - i) / delay) * (buffer[(i - delay) | 0] ?? 0)) /
              2 /
              safeVolume)
        : s;

      if (filter) {
        s = y1 = b2 * x2 + b1 * (x2 = x1) + b0 * (x1 = s) - a2 * y2 - a1 * (y2 = y1);
      }
    }

    f = (frequency += slide += deltaSlide) * Math.cos(modulation * modOffset++);
    t += f + f * noise * (((i * i * twoPi) % 2) - 1);

    if (jump && ++jump > pitchJumpTime) {
      frequency += pitchJump;
      startFrequency += pitchJump;
      jump = 0;
    }

    if (repeatTime && !(++repeat % repeatTime)) {
      frequency = startFrequency;
      slide = startSlide;
      jump ||= 1;
    }
  }

  return buffer;
}

/**
 * Scale a rendered sound so its loudest sample is exactly `peak`.
 *
 * Normalizing keeps the per-effect mix gains meaningful and makes the worst-case
 * sum of simultaneous voices mathematically bounded, which is how clipping is
 * ruled out rather than just eyeballed. Silent buffers stay silent.
 */
export function normalizeSamples(
  samples: Float32Array,
  peak: number = zzfxConfig.normalizedPeak,
): Float32Array {
  const target = Number.isFinite(peak) ? Math.max(0, Math.min(1, peak)) : zzfxConfig.normalizedPeak;
  let loudest = 0;

  for (const sample of samples) {
    const magnitude = Math.abs(sample);

    if (magnitude > loudest) {
      loudest = magnitude;
    }
  }

  if (loudest === 0) {
    return new Float32Array(samples);
  }

  if (target === 0) {
    return new Float32Array(samples.length);
  }

  const scale = target / loudest;
  const normalized = new Float32Array(samples.length);

  for (let index = 0; index < samples.length; index += 1) {
    normalized[index] = samples[index] * scale;
  }

  return normalized;
}

/** Peak absolute sample of a buffer, for tests and the clipping check. */
export function peakAmplitude(samples: Float32Array): number {
  let peak = 0;

  for (const sample of samples) {
    const magnitude = Math.abs(sample);

    if (magnitude > peak) {
      peak = magnitude;
    }
  }

  return peak;
}
