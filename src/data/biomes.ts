import type { EnemyId } from './enemies';

/**
 * One biome (docs/02-game-design.md, section 9).
 *
 * `enemyIds` lists the regular enemies that can appear in wave rooms. Elites are
 * a runtime modifier on a normal enemy and bosses get their own room, so both
 * stay out of this list (tasks 2.7/2.8). Biome 1 currently knows only the
 * Crawler; the rest of its bestiary arrives with the enemy content in 2.7.
 */
export interface BiomeDefinition {
  readonly id: string;
  readonly name: string;
  /** Short art-direction note, used by the HUD and room tints later. */
  readonly theme: string;
  readonly enemyIds: readonly EnemyId[];
  /** Boss enemy id, or null while the biome has no boss yet. */
  readonly bossId: EnemyId | null;
}

export const biomeDefinitions = {
  ruins: {
    id: 'ruins',
    name: 'Руины',
    theme: 'Серо-синий камень',
    enemyIds: ['crawler'],
    bossId: null,
  },
} as const satisfies Record<string, BiomeDefinition>;

export type BiomeId = keyof typeof biomeDefinitions;
