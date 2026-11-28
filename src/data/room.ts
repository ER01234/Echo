import type { BiomeId } from './biomes';
import type { EnemyId } from './enemies';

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
  /** Wave that receives one elite in addition to its regular enemies. */
  eliteWaveIndex: 5,
  /** Temporary run structure until 2.9: room 3 is the boss arena. */
  bossRoomIndex: 3,
  /** Boss spawn point from the top edge, pixels. */
  bossSpawnY: 380,
} as const;

export type RoomConfig = typeof roomConfig;

/** One enemy kind and its relative weight inside a wave. */
export interface WaveRecipeEntry {
  readonly kind: EnemyId;
  readonly share: number;
}

/**
 * Biome 1 wave recipe, one entry per wave. Shares are relative and normalised
 * by the generator, so they do not need to add up to exactly 1.
 *
 * The curve introduces one new behaviour at a time: chasers, then the ranged
 * Archer, then the shielded charger, the Bomber and finally the blinking Ghost.
 * The elite joins wave 6, leaving one mixed wave before the room ends.
 */
export const waveRecipes: readonly (readonly WaveRecipeEntry[])[] = [
  [{ kind: 'crawler', share: 1 }],
  [
    { kind: 'crawler', share: 0.7 },
    { kind: 'rat', share: 0.3 },
  ],
  [
    { kind: 'crawler', share: 0.5 },
    { kind: 'rat', share: 0.2 },
    { kind: 'archer', share: 0.3 },
  ],
  [
    { kind: 'crawler', share: 0.35 },
    { kind: 'rat', share: 0.2 },
    { kind: 'archer', share: 0.2 },
    { kind: 'shieldbearer', share: 0.25 },
  ],
  [
    { kind: 'crawler', share: 0.3 },
    { kind: 'rat', share: 0.2 },
    { kind: 'archer', share: 0.25 },
    { kind: 'bomber', share: 0.25 },
  ],
  [
    { kind: 'crawler', share: 0.3 },
    { kind: 'rat', share: 0.2 },
    { kind: 'archer', share: 0.2 },
    { kind: 'bomber', share: 0.2 },
    { kind: 'ghost', share: 0.1 },
  ],
  [
    { kind: 'rat', share: 0.2 },
    { kind: 'archer', share: 0.2 },
    { kind: 'shieldbearer', share: 0.2 },
    { kind: 'bomber', share: 0.2 },
    { kind: 'ghost', share: 0.2 },
  ],
  [
    { kind: 'crawler', share: 0.2 },
    { kind: 'archer', share: 0.2 },
    { kind: 'shieldbearer', share: 0.2 },
    { kind: 'bomber', share: 0.2 },
    { kind: 'ghost', share: 0.2 },
  ],
];

/**
 * Biome 2 "Mires" recipe.
 *
 * The swap is deliberate: bodies that block instead of dodge, a poison spitter
 * that punishes standing still, a leaping frog, the fast gnat swarm, the
 * exploding Rotter and finally the stationary Root turret. The elite joins the
 * same wave as in the ruins, so both biomes share one pacing contract.
 */
export const mireWaveRecipes: readonly (readonly WaveRecipeEntry[])[] = [
  [{ kind: 'mireSlug', share: 1 }],
  [
    { kind: 'mireSlug', share: 0.6 },
    { kind: 'gnatSwarm', share: 0.4 },
  ],
  [
    { kind: 'mireSlug', share: 0.5 },
    { kind: 'gnatSwarm', share: 0.25 },
    { kind: 'spitter', share: 0.25 },
  ],
  [
    { kind: 'mireSlug', share: 0.35 },
    { kind: 'gnatSwarm', share: 0.2 },
    { kind: 'spitter', share: 0.2 },
    { kind: 'rotter', share: 0.25 },
  ],
  [
    { kind: 'mireSlug', share: 0.25 },
    { kind: 'gnatSwarm', share: 0.2 },
    { kind: 'spitter', share: 0.2 },
    { kind: 'mireFrog', share: 0.35 },
  ],
  [
    { kind: 'mireSlug', share: 0.2 },
    { kind: 'gnatSwarm', share: 0.2 },
    { kind: 'rotter', share: 0.2 },
    { kind: 'mireFrog', share: 0.2 },
    { kind: 'mireRoot', share: 0.2 },
  ],
  [
    { kind: 'gnatSwarm', share: 0.2 },
    { kind: 'spitter', share: 0.2 },
    { kind: 'rotter', share: 0.2 },
    { kind: 'mireFrog', share: 0.2 },
    { kind: 'mireRoot', share: 0.2 },
  ],
  [
    { kind: 'mireSlug', share: 0.15 },
    { kind: 'gnatSwarm', share: 0.15 },
    { kind: 'spitter', share: 0.2 },
    { kind: 'rotter', share: 0.2 },
    { kind: 'mireFrog', share: 0.15 },
    { kind: 'mireRoot', share: 0.15 },
  ],
];

/**
 * Biome 3 "Spire" recipe.
 *
 * The last biome is the technical one: a shielded charger, a fast drone, a
 * ranged mage, a blinking clone that splits, a kamikaze spark and a stationary
 * keeper. The elite joins wave 6 like in the other biomes.
 */
export const spireWaveRecipes: readonly (readonly WaveRecipeEntry[])[] = [
  [{ kind: 'spireKnight', share: 1 }],
  [
    { kind: 'spireKnight', share: 0.6 },
    { kind: 'spireDrone', share: 0.4 },
  ],
  [
    { kind: 'spireKnight', share: 0.45 },
    { kind: 'spireDrone', share: 0.3 },
    { kind: 'spireMage', share: 0.25 },
  ],
  [
    { kind: 'spireKnight', share: 0.35 },
    { kind: 'spireDrone', share: 0.25 },
    { kind: 'spireMage', share: 0.2 },
    { kind: 'spireClone', share: 0.2 },
  ],
  [
    { kind: 'spireKnight', share: 0.3 },
    { kind: 'spireMage', share: 0.25 },
    { kind: 'spireClone', share: 0.2 },
    { kind: 'spireSpark', share: 0.25 },
  ],
  [
    { kind: 'spireKnight', share: 0.2 },
    { kind: 'spireDrone', share: 0.2 },
    { kind: 'spireMage', share: 0.2 },
    { kind: 'spireClone', share: 0.2 },
    { kind: 'spireSpark', share: 0.2 },
  ],
  [
    { kind: 'spireDrone', share: 0.2 },
    { kind: 'spireMage', share: 0.2 },
    { kind: 'spireClone', share: 0.2 },
    { kind: 'spireSpark', share: 0.2 },
    { kind: 'spireKeeper', share: 0.2 },
  ],
  [
    { kind: 'spireKnight', share: 0.15 },
    { kind: 'spireDrone', share: 0.15 },
    { kind: 'spireMage', share: 0.15 },
    { kind: 'spireClone', share: 0.15 },
    { kind: 'spireSpark', share: 0.2 },
    { kind: 'spireKeeper', share: 0.2 },
  ],
];

/** Wave table of every shipped biome, keyed by the biome id. */
export const biomeWaveRecipes: Readonly<Record<BiomeId, readonly (readonly WaveRecipeEntry[])[]>> =
  {
    ruins: waveRecipes,
    mires: mireWaveRecipes,
    spire: spireWaveRecipes,
  };
