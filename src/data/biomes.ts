import type { EnemyId } from './enemies';

/**
 * One biome (docs/02-game-design.md, section 9).
 *
 * `enemyIds` lists the six regular enemies that can appear in wave rooms.
 * `eliteIds` holds the biome's elite definitions; the room generator injects
 * one elite into a late wave. Bosses get their own room and their own slot.
 */
export interface BiomeDefinition {
  readonly id: string;
  readonly name: string;
  /** Short art-direction note, used by the HUD and room tints later. */
  readonly theme: string;
  readonly enemyIds: readonly EnemyId[];
  readonly eliteIds: readonly EnemyId[];
  /** Boss enemy id, or null while the biome has no boss yet. */
  readonly bossId: EnemyId | null;
}

export const biomeDefinitions = {
  ruins: {
    id: 'ruins',
    name: 'Руины',
    theme: 'Серо-синий камень',
    enemyIds: ['crawler', 'archer', 'rat', 'shieldbearer', 'bomber', 'ghost'],
    eliteIds: ['ruinWarden'],
    bossId: 'stoneGuardian',
  },
} as const satisfies Record<string, BiomeDefinition>;

export type BiomeId = keyof typeof biomeDefinitions;
