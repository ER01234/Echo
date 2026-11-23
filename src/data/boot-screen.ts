/**
 * Copy and timing for the "press to start" screen (task 0.4).
 *
 * The screen only exists to consume the first user gesture, which browsers
 * require before Web Audio may play.
 */
export const bootScreen = {
  title: 'ECHO',
  prompt: 'Нажмите, чтобы начать',
  /** Duration of one half of the prompt pulse, in milliseconds. */
  pulseDurationMs: 900,
  /** Lowest alpha the pulsing prompt fades to. */
  pulseMinAlpha: 0.35,
} as const;

export type BootScreen = typeof bootScreen;
