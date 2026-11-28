import type { EnemyId } from './enemies';
import type { PaletteColor } from './palette';

/**
 * Which procedural floor the arena uses.
 *
 * The art direction is "geometric neon" with no external sprites, so a biome is
 * a palette combination plus a drawing recipe rather than a tileset image.
 */
export const arenaPatterns = ['stone', 'bog', 'spire'] as const;

export type ArenaPattern = (typeof arenaPatterns)[number];

export function isArenaPattern(value: unknown): value is ArenaPattern {
  return typeof value === 'string' && (arenaPatterns as readonly string[]).includes(value);
}

/** Colours and pattern for one biome's arena floor (all keys from `palette`). */
export interface BiomeArena {
  /** Floor fill behind the whole arena. */
  readonly floor: PaletteColor;
  /** Tile joints or ripple lines. */
  readonly grid: PaletteColor;
  /** Decorative stone slabs, moss patches and fog blobs. */
  readonly accent: PaletteColor;
  readonly pattern: ArenaPattern;
}

/**
 * One biome (docs/02-game-design.md, section 9).
 *
 * `enemyIds` lists the six regular enemies that can appear in wave rooms.
 * `eliteIds` holds the biome's elite definitions; the room generator injects
 * one elite into a late wave. Bosses get their own room and their own slot.
 * `waveRecipes` live in `data/room.ts`, keyed by the biome id.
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
  readonly arena: BiomeArena;
}

export const biomeDefinitions = {
  ruins: {
    id: 'ruins',
    name: 'Руины',
    theme: 'Серо-синий камень',
    enemyIds: ['crawler', 'archer', 'rat', 'shieldbearer', 'bomber', 'ghost'],
    eliteIds: ['ruinWarden'],
    bossId: 'stoneGuardian',
    arena: {
      floor: 'bg',
      grid: 'line',
      accent: 'steel',
      pattern: 'stone',
    },
  },
  mires: {
    id: 'mires',
    name: 'Топи',
    theme: 'Зелёные туманы',
    enemyIds: ['mireSlug', 'spitter', 'mireFrog', 'gnatSwarm', 'rotter', 'mireRoot'],
    eliteIds: ['bogElder'],
    bossId: 'mireMother',
    arena: {
      floor: 'void',
      grid: 'poison',
      accent: 'poison',
      pattern: 'bog',
    },
  },
  spire: {
    id: 'spire',
    name: 'Шпиль',
    theme: 'Фиолетовый, молнии',
    enemyIds: ['spireKnight', 'spireMage', 'spireDrone', 'spireClone', 'spireSpark', 'spireKeeper'],
    eliteIds: ['spireWarden'],
    bossId: 'antichronicler',
    arena: {
      floor: 'bg',
      grid: 'resonance',
      accent: 'resonance',
      pattern: 'spire',
    },
  },
} as const satisfies Record<string, BiomeDefinition>;

export type BiomeId = keyof typeof biomeDefinitions;

/**
 * The order biomes are played in a run (docs/02: three biomes). The run
 * structure derives every room's biome from this list, so adding a biome is a
 * data change plus the run length.
 */
export const biomeOrder: readonly BiomeId[] = ['ruins', 'mires', 'spire'];
