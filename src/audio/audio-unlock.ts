/**
 * Audio unlock helper.
 *
 * Browsers keep an AudioContext suspended until the first user gesture, so the
 * boot screen resumes it explicitly inside the gesture handler. Phaser installs
 * its own unlock listeners as well; doing it here makes the moment deterministic
 * and allows the result to be logged and verified.
 *
 * The module has no Phaser import: it accepts anything shaped like a Web Audio
 * sound manager, which keeps it unit-testable in plain Node.
 */

export type AudioUnlockStatus = AudioContextState | 'unavailable';

/** The part of an AudioContext that unlocking needs. */
export interface AudioContextLike {
  state: AudioContextState;
  resume: () => Promise<void>;
}

/** The part of Phaser's WebAudioSoundManager that unlocking needs. */
export interface UnlockableAudio {
  readonly context?: AudioContextLike | null;
  /** Set at runtime by Phaser, but missing from its typings. */
  unlocked?: boolean;
}

export interface AudioUnlockResult {
  status: AudioUnlockStatus;
  /** True when this call had to resume the context itself. */
  resumed: boolean;
}

/**
 * Resumes the audio context if needed.
 *
 * Must be called from a user gesture handler (a pointer or key event), and the
 * synchronous part of the call must run inside that handler.
 *
 * Never throws: a failed unlock must not block gameplay, so the caller only
 * logs the outcome and starts the game regardless.
 */
export async function unlockAudio(
  audio: UnlockableAudio | null | undefined,
): Promise<AudioUnlockResult> {
  const context = audio?.context;

  if (!context) {
    return { status: 'unavailable', resumed: false };
  }

  if (context.state === 'running') {
    markUnlocked(audio);
    return { status: 'running', resumed: false };
  }

  if (context.state === 'closed') {
    return { status: 'closed', resumed: false };
  }

  try {
    await context.resume();
  } catch {
    return { status: context.state, resumed: false };
  }

  // Read the state again after the await: TypeScript keeps the narrowing from
  // the checks above, but `resume()` may have changed it at runtime.
  const state = context.state as AudioContextState;

  if (state !== 'running') {
    return { status: state, resumed: true };
  }

  markUnlocked(audio);
  return { status: 'running', resumed: true };
}

function markUnlocked(audio: UnlockableAudio): void {
  audio.unlocked = true;
}
