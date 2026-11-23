/**
 * Room timing and wave pacing.
 *
 * docs/02-game-design.md fixes a wave room at 45 seconds but leaves the wave
 * table open. These numbers are the approved proposal for task 1.7; the
 * balance bot in task 1.9 and the balance pass in task 5.5 will tune them.
 */
export const roomConfig = {
  durationSeconds: 45,
  /** Delay before the first wave, seconds. */
  firstSpawnAt: 0.5,
  /** Seconds between waves. */
  spawnInterval: 6,
  /** Enemies in the first wave. */
  initialCount: 6,
  /** Extra enemies per wave. */
  countGrowth: 2,
  /** Hard cap on simultaneously alive enemies (matches the performance target). */
  maxAlive: 150,
  /** Seeded jitter applied to a wave's spawn time, seconds. */
  timeJitter: 0.25,
  /** Seeded jitter applied to a wave's enemy count. */
  countJitter: 1,
} as const;

export type RoomConfig = typeof roomConfig;
