/**
 * Balance-bot tuning (task 1.9).
 *
 * These are policy parameters, not game balance: they only decide how the stub
 * bot moves. Real balance numbers stay in `player.ts`, `enemies.ts` and
 * `room.ts`.
 */
export const botConfig = {
  /** Runs per `npm run balance` when `--runs` is not given. */
  defaultRuns: 20,
  /** First seed when `--seed` is not given. */
  defaultSeed: 1,
  /** Flee from an enemy closer than this, pixels. */
  fleeRadius: 160,
  /** Request a dash when an enemy is closer than this, pixels. */
  dashRadius: 90,
  /** Seek a shard within this distance when no enemy is close, pixels. */
  shardSeekRadius: 320,
  /** Stop drifting once this close to the arena centre, pixels. */
  centerTolerance: 40,
  /** Use the signature ability when the nearest threat is closer than this. */
  abilityRadius: 220,
  /** Keep this much distance from a damaging hazard, pixels. */
  hazardMargin: 14,
  /** Keep this much distance from a wind-up explosion or slam, pixels. */
  dangerMargin: 12,
  /** Take the heal portal below this HP fraction when it is offered. */
  healPortalThreshold: 0.55,
  /** Hard cap on one boss fight, seconds; a real fight takes 20-60. */
  bossMaxSeconds: 150,
  /** Extra simulated seconds after the room timer, to observe the outcome. */
  maxOvertimeSeconds: 2,
} as const;

export type BotConfig = typeof botConfig;
