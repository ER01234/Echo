import { describe, expect, it } from 'vitest';
import { biomeDefinitions } from '../../src/data/biomes';
import type { BiomeDefinition } from '../../src/data/biomes';
import { enemyDefinitions } from '../../src/data/enemies';
import type { BossDefinition, EnemyDefinition } from '../../src/data/enemies';
import { biomeWaveRecipes } from '../../src/data/room';
import { contentDatabase, findContentIssues } from '../../src/data/validation';
import type { ContentDatabase } from '../../src/data/validation';

function issuesOf(database: ContentDatabase): string {
  return findContentIssues(database)
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join('\n');
}

function withEnemy(id: string, enemy: EnemyDefinition): ContentDatabase {
  return { ...contentDatabase, enemies: { ...contentDatabase.enemies, [id]: enemy } };
}

function withBiome(biome: BiomeDefinition): ContentDatabase {
  return { ...contentDatabase, biomes: { testBiome: biome } };
}

const mires = biomeDefinitions.mires;

const mother: EnemyDefinition = enemyDefinitions.mireMother;

if (mother.boss === undefined) {
  throw new Error('the shipped mire boss needs a phase script');
}

/** Narrowed once so the closures below do not have to re-check it. */
const bossScript: BossDefinition = mother.boss;

/**
 * Copy the shipped Mother with one edited phase. The casts keep the test focused
 * on the validator: it feeds broken data on purpose.
 */
function motherWithPhase(
  phaseIndex: number,
  edit: (phase: BossDefinition['phases'][number]) => unknown,
): EnemyDefinition {
  const phases = bossScript.phases.map((phase, index) =>
    index === phaseIndex ? edit(phase) : phase,
  );

  return { ...mother, boss: { ...bossScript, phases } } as unknown as EnemyDefinition;
}

describe('biome 2 data', () => {
  it('ships six normal enemies, one elite and one boss', () => {
    expect(mires.id).toBe('mires');
    expect(mires.name).toBe('Топи');
    expect(mires.enemyIds).toHaveLength(6);
    expect(mires.eliteIds).toEqual(['bogElder']);
    expect(mires.bossId).toBe('mireMother');

    for (const enemyId of mires.enemyIds) {
      expect(enemyDefinitions[enemyId].role).toBe('normal');
    }

    expect(enemyDefinitions.bogElder.role).toBe('elite');
    expect(enemyDefinitions.mireMother.role).toBe('boss');
  });

  it('uses the palette and the bog floor pattern for its arena', () => {
    expect(mires.arena.pattern).toBe('bog');
    expect(mires.arena.floor).toBe('void');
    expect(mires.arena.grid).toBe('poison');
    expect(mires.arena.accent).toBe('poison');
  });

  it('keeps every wave recipe inside the biome enemy list', () => {
    const recipes = biomeWaveRecipes.mires;

    expect(recipes).toHaveLength(8);

    for (const recipe of recipes) {
      for (const entry of recipe) {
        expect(mires.enemyIds, `recipe uses ${entry.kind}`).toContain(entry.kind);
      }
    }
  });

  it('ships the egg as a support spawn rather than a wave enemy', () => {
    const egg = enemyDefinitions.spawnEgg;

    expect(egg.role).toBe('normal');
    expect(mires.enemyIds).not.toContain('spawnEgg');
    expect(egg.speed).toBe(0);
    expect(egg.contactDamage).toBe(0);
    expect(egg.attack).toEqual({ kind: 'hatch', telegraph: 2.6, spawn: 'gnatSwarm', count: 3 });
  });

  it('paints the Mother of Mires with venom', () => {
    const phases = bossScript.phases;
    const lastPhase = phases[phases.length - 1];

    expect(bossScript.title).toBe('МАТЬ ТОПЕЙ');
    expect(mother.color).toBe('poison');
    expect(phases[1].volley?.color).toBe('poison');
    expect(lastPhase.slam.hazard?.color).toBe('poison');
    expect(lastPhase.summon?.summons[0]).toEqual({ kind: 'spawnEgg', count: 3 });
  });
});

describe('biome 2 validation', () => {
  it('accepts the shipped content', () => {
    expect(findContentIssues()).toEqual([]);
  });

  it('rejects an egg without a telegraph', () => {
    const egg = {
      ...enemyDefinitions.spawnEgg,
      attack: { kind: 'hatch', telegraph: 0, spawn: 'gnatSwarm', count: 3 },
    } as unknown as EnemyDefinition;

    expect(issuesOf(withEnemy('spawnEgg', egg))).toContain(
      'enemies.spawnEgg.attack.telegraph: must be > 0',
    );
  });

  it('rejects an egg hatching an unknown enemy', () => {
    const egg = {
      ...enemyDefinitions.spawnEgg,
      attack: { kind: 'hatch', telegraph: 2, spawn: 'missingBrood', count: 2 },
    } as unknown as EnemyDefinition;

    expect(issuesOf(withEnemy('spawnEgg', egg))).toContain(
      'enemies.spawnEgg.attack.spawn: unknown enemy "missingBrood"',
    );
  });

  it('rejects an egg hatching a boss', () => {
    const egg = {
      ...enemyDefinitions.spawnEgg,
      attack: { kind: 'hatch', telegraph: 2, spawn: 'mireMother', count: 1 },
    } as unknown as EnemyDefinition;

    expect(issuesOf(withEnemy('spawnEgg', egg))).toContain(
      'enemies.spawnEgg.attack.spawn: an egg must not hatch a boss',
    );
  });

  it('rejects a hazard that would tick every frame', () => {
    const broken = motherWithPhase(0, (phase) => ({
      ...phase,
      slam: { ...phase.slam, hazard: { ...(phase.slam.hazard ?? {}), tickInterval: 0 } },
    }));

    expect(issuesOf(withEnemy('mireMother', broken))).toContain(
      'enemies.mireMother.boss.phases[0].slam.hazard.tickInterval: must be > 0',
    );
  });

  it('rejects an unknown colour on a boss attack', () => {
    const brokenSlam = motherWithPhase(0, (phase) => ({
      ...phase,
      slam: { ...phase.slam, color: 'neon' },
    }));
    const brokenVolley = motherWithPhase(1, (phase) => ({
      ...phase,
      volley: { ...phase.volley, color: 'neon' },
    }));

    expect(issuesOf(withEnemy('mireMother', brokenSlam))).toContain(
      'enemies.mireMother.boss.phases[0].slam.color: unknown palette colour neon',
    );
    expect(issuesOf(withEnemy('mireMother', brokenVolley))).toContain(
      'enemies.mireMother.boss.phases[1].volley.color: unknown palette colour neon',
    );
  });

  it('rejects an unknown arena pattern and colour', () => {
    const badPattern = {
      ...mires,
      arena: { ...mires.arena, pattern: 'sand' },
    } as unknown as BiomeDefinition;
    const badFloor = {
      ...mires,
      arena: { ...mires.arena, floor: 'neon' },
    } as unknown as BiomeDefinition;

    expect(issuesOf(withBiome(badPattern))).toContain(
      'biomes.testBiome.arena.pattern: unknown arena pattern sand',
    );
    expect(issuesOf(withBiome(badFloor))).toContain(
      'biomes.testBiome.arena.floor: unknown palette colour neon',
    );
  });
});
