/**
 * Enemy definitions for biome 1 (docs/02-game-design.md, section 9).
 *
 * Only numbers that the simulation needs are here. Task 1.4 adds the first
 * enemy, the Crawler; the rest of the biome and its elites arrive in task 2.7.
 */
export interface EnemyDefinition {
  readonly id: string;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  /** Contact damage dealt to the player when the bodies overlap. */
  readonly contactDamage: number;
}

export const enemyDefinitions = {
  crawler: { id: 'crawler', name: 'Ползун', hp: 10, speed: 90, radius: 12, contactDamage: 5 },
} as const satisfies Record<string, EnemyDefinition>;

export type EnemyId = keyof typeof enemyDefinitions;

/**
 * Temporary opening ring for task 1.4: proves the enemy pool and the spawn
 * pattern. Task 1.7 replaces it with seeded wave tables.
 */
export const enemyRing = {
  count: 150,
  /** Distance from the arena border, pixels. */
  inset: 24,
} as const;

export type EnemyRing = typeof enemyRing;
