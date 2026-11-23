/**
 * Room timing.
 *
 * docs/02-game-design.md sets a wave room at 45 seconds. Task 1.6 only shows
 * the countdown; the win condition and wave tables arrive in task 1.7.
 */
export const roomConfig = {
  durationSeconds: 45,
} as const;

export type RoomConfig = typeof roomConfig;
