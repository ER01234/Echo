/**
 * Simulation-wide constants.
 *
 * Gameplay numbers live in `src/data/` (see AGENTS.md), so the simulation can
 * stay a set of small, pure modules without Phaser, DOM or `Math.random()`.
 */
export const simConfig = {
  /** Fixed simulation step in seconds: the whole sim runs at exactly 60 Hz. */
  fixedStep: 1 / 60,
  /** Upper bound on catch-up steps per frame, so a lag spike cannot spiral. */
  maxStepsPerFrame: 5,
  /** Spatial hash cell size in pixels (see docs/03-tech-architecture.md). */
  gridCellSize: 64,
  /** Arena bounds in world pixels. */
  arenaWidth: 1600,
  arenaHeight: 1200,
  /** Hard cap on simultaneously active entities: the entity pool capacity. */
  maxEntities: 512,
  /** Placeholder body radius until per-kind enemy/weapon data exists (task 2.1). */
  defaultEntityRadius: 8,
  /** Fallback run seed used by the standard mode (task 4.7). */
  defaultRunSeed: 1,
} as const;

export type SimConfig = typeof simConfig;
