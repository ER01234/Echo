import { describe, expect, it } from 'vitest';
import { createSfx } from '../../src/audio/sfx';
import type { AudioSettings } from '../../src/data/settings';
import { sfxIds, sfxMixConfig } from '../../src/data/sfx';

class FakeParam {
  value = 0;
  readonly targets: number[] = [];

  setValueAtTime(value: number): void {
    this.value = value;
  }

  setTargetAtTime(value: number): void {
    this.value = value;
    this.targets.push(value);
  }

  cancelScheduledValues(): void {
    // No scheduled automation in the fake graph.
  }
}

class FakeNode {
  readonly connected: FakeNode[] = [];

  connect<T extends FakeNode>(node: T): T {
    this.connected.push(node);

    return node;
  }

  disconnect(): void {
    this.connected.length = 0;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
}

class FakeBuffer {
  readonly data: Float32Array;

  constructor(length: number) {
    this.data = new Float32Array(length);
  }

  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  playbackRate = new FakeParam();

  start(): void {
    this.started = true;
  }

  stop(): void {
    this.stopped = true;
    this.onended?.();
  }
}

class FakeContext {
  currentTime = 0;
  readonly destination = new FakeNode();
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  buffersCreated = 0;

  createGain(): FakeGain {
    const gain = new FakeGain();

    this.gains.push(gain);

    return gain;
  }

  createDynamicsCompressor(): FakeCompressor {
    return new FakeCompressor();
  }

  createBuffer(_channels: number, length: number): FakeBuffer {
    this.buffersCreated += 1;

    return new FakeBuffer(length);
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource();

    this.sources.push(source);

    return source;
  }
}

function makeContext(): { context: AudioContext; fake: FakeContext } {
  const fake = new FakeContext();

  return { context: fake as unknown as AudioContext, fake };
}

const settings: AudioSettings = { musicVolume: 0.6, sfxVolume: 0.8, muted: false };

describe('createSfx', () => {
  it('stays silent without an audio context', () => {
    const handle = createSfx(null, settings);

    expect(handle.play('shot')).toBe(false);
    expect(handle.activeVoices).toBe(0);
    expect(() => handle.stop()).not.toThrow();
  });

  it('applies the SFX volume to the master gain', () => {
    const { context, fake } = makeContext();

    createSfx(context, settings);

    expect(fake.gains[0]?.gain.value).toBeCloseTo(0.8, 6);
  });

  it('starts a voice and caches the rendered buffer', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);

    expect(handle.play('shot')).toBe(true);
    expect(fake.sources).toHaveLength(1);
    expect(fake.buffersCreated).toBe(1);

    fake.currentTime = 1;

    expect(handle.play('shot')).toBe(true);
    expect(fake.sources).toHaveLength(2);
    expect(fake.buffersCreated).toBe(1);
  });

  it('suppresses a second play inside the minimum interval', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);

    expect(handle.play('shot')).toBe(true);
    fake.currentTime = 0.01;

    expect(handle.play('shot')).toBe(false);
    expect(fake.sources).toHaveLength(1);
  });

  it('plays a different effect while the first one is cooling down', () => {
    const { context } = makeContext();
    const handle = createSfx(context, settings);

    expect(handle.play('shot')).toBe(true);
    expect(handle.play('hit')).toBe(true);
  });

  it('caps simultaneous voices', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);
    const ids = sfxIds.slice(0, sfxMixConfig.maxVoices + 1);

    for (const id of ids) {
      handle.play(id);
    }

    expect(handle.activeVoices).toBe(sfxMixConfig.maxVoices);
    expect(fake.sources).toHaveLength(sfxMixConfig.maxVoices);
  });

  it('frees a voice when its source ends', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);

    handle.play('shot');
    fake.sources[0]?.onended?.();

    expect(handle.activeVoices).toBe(0);

    fake.currentTime = 1;

    expect(handle.play('shot')).toBe(true);
  });

  it('mutes immediately and restores the volume', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);

    handle.setSettings({ ...settings, muted: true });

    expect(fake.gains[0]?.gain.value).toBe(0);
    expect(handle.play('shot')).toBe(false);
    expect(handle.activeVoices).toBe(0);

    handle.setSettings(settings);

    expect(fake.gains[0]?.gain.value).toBeCloseTo(0.8, 6);
    expect(handle.play('shot')).toBe(true);
  });

  it('stops every live voice and ignores later plays', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, settings);

    handle.play('shot');
    handle.play('hit');
    handle.stop();

    expect(fake.sources.every((source) => source.stopped)).toBe(true);
    expect(handle.activeVoices).toBe(0);
    expect(handle.play('pickup')).toBe(false);
  });

  it('does not start any voice with zero volume', () => {
    const { context, fake } = makeContext();
    const handle = createSfx(context, { ...settings, sfxVolume: 0 });

    expect(handle.play('shot')).toBe(false);
    expect(fake.sources).toHaveLength(0);
  });
});
