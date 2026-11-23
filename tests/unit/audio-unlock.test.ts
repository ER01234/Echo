import { describe, expect, it, vi } from 'vitest';
import { unlockAudio } from '../../src/audio/audio-unlock';

/** Builds a context stub whose state flips to `running` on a successful resume. */
function createContext(initial: AudioContextState, resumeSucceeds = true) {
  const resume = vi.fn(async () => {
    if (!resumeSucceeds) {
      throw new Error('gesture required');
    }
    context.state = 'running';
  });

  const context = { state: initial, resume };

  return context;
}

describe('unlockAudio', () => {
  it('does not resume an already running context', async () => {
    const context = createContext('running');
    const audio = { context, unlocked: false };

    const result = await unlockAudio(audio);

    expect(result).toEqual({ status: 'running', resumed: false });
    expect(context.resume).not.toHaveBeenCalled();
    expect(audio.unlocked).toBe(true);
  });

  it('resumes a suspended context and marks the manager unlocked', async () => {
    const context = createContext('suspended');
    const audio = { context, unlocked: false };

    const result = await unlockAudio(audio);

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 'running', resumed: true });
    expect(audio.unlocked).toBe(true);
  });

  it('reports a suspended context when the browser rejects the resume', async () => {
    const context = createContext('suspended', false);
    const audio = { context, unlocked: false };

    const result = await unlockAudio(audio);

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 'suspended', resumed: false });
    expect(audio.unlocked).toBe(false);
  });

  it('does not resume a closed context', async () => {
    const context = createContext('closed');
    const audio = { context, unlocked: false };

    const result = await unlockAudio(audio);

    expect(result).toEqual({ status: 'closed', resumed: false });
    expect(context.resume).not.toHaveBeenCalled();
  });

  it('reports unavailable when the sound manager has no AudioContext', async () => {
    await expect(unlockAudio({ unlocked: false })).resolves.toEqual({
      status: 'unavailable',
      resumed: false,
    });
    await expect(unlockAudio(undefined)).resolves.toEqual({
      status: 'unavailable',
      resumed: false,
    });
  });

  it('is idempotent: a second call sees a running context', async () => {
    const context = createContext('suspended');
    const audio = { context, unlocked: false };

    const first = await unlockAudio(audio);
    const second = await unlockAudio(audio);

    expect(first.resumed).toBe(true);
    expect(second).toEqual({ status: 'running', resumed: false });
    expect(context.resume).toHaveBeenCalledTimes(1);
  });
});
