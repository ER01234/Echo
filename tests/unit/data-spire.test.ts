import { describe, expect, it } from 'vitest';
import { biomeDefinitions } from '../../src/data/biomes';
import type { BiomeDefinition } from '../../src/data/biomes';
import { enemyDefinitions } from '../../src/data/enemies';
import type { BossDefinition, EnemyDefinition } from '../../src/data/enemies';
import { biomeMusicTrack, musicTracks } from '../../src/data/music';
import { biomeWaveRecipes, roomConfig } from '../../src/data/room';
import { depthNumerals, runEndConfig } from '../../src/data/run-end';
import { contentDatabase, findContentIssues } from '../../src/data/validation';
import type { ContentDatabase } from '../../src/data/validation';
import { runStructure, biomeIdForRoom } from '../../src/sim/run';

const spire = biomeDefinitions.spire;
const clone: EnemyDefinition = enemyDefinitions.spireClone;
const boss: EnemyDefinition = enemyDefinitions.antichronicler;
const bossScript = boss.boss as BossDefinition;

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

function bossWithPhase(
  phaseIndex: number,
  edit: (phase: BossDefinition['phases'][number]) => unknown,
): EnemyDefinition {
  const phases = bossScript.phases.map((phase, index) =>
    index === phaseIndex ? edit(phase) : phase,
  );

  return { ...boss, boss: { ...bossScript, phases } } as unknown as EnemyDefinition;
}

describe('biome 3 data', () => {
  it('ships six normal enemies, one elite and the Antichronicler', () => {
    expect(spire.id).toBe('spire');
    expect(spire.name).toBe('Шпиль');
    expect(spire.enemyIds).toEqual([
      'spireKnight',
      'spireMage',
      'spireDrone',
      'spireClone',
      'spireSpark',
      'spireKeeper',
    ]);
    expect(spire.eliteIds).toEqual(['spireWarden']);
    expect(spire.bossId).toBe('antichronicler');

    for (const enemyId of spire.enemyIds) {
      expect(enemyDefinitions[enemyId].role).toBe('normal');
    }

    expect(enemyDefinitions.spireWarden.role).toBe('elite');
    expect(enemyDefinitions.antichronicler.role).toBe('boss');
  });

  it('gives every spire enemy its own colour', () => {
    const ids = [...spire.enemyIds, ...spire.eliteIds];
    const colors = new Set(ids.map((enemyId) => enemyDefinitions[enemyId].color));

    expect(colors.size).toBe(ids.length);
  });

  it('uses the spire arena pattern and the violet palette', () => {
    expect(spire.arena.pattern).toBe('spire');
    expect(spire.arena.grid).toBe('resonance');
    expect(spire.arena.accent).toBe('resonance');
  });

  it('keeps every wave recipe inside the biome enemy list', () => {
    const recipes = biomeWaveRecipes.spire;

    expect(recipes).toHaveLength(8);

    for (const recipe of recipes) {
      for (const entry of recipe) {
        expect(spire.enemyIds).toContain(entry.kind);
      }
    }

    const kinds = new Set(recipes.flatMap((recipe) => recipe.map((entry) => entry.kind)));

    for (const enemyId of spire.enemyIds) {
      expect(kinds.has(enemyId), enemyId).toBe(true);
    }

    const eliteWave = recipes[roomConfig.eliteWaveIndex].map((entry) => entry.kind);

    expect(eliteWave).not.toContain('spireWarden');
    expect(spire.eliteIds).toEqual(['spireWarden']);
  });

  it('splits the Clone into two shards on death', () => {
    const shard: EnemyDefinition = enemyDefinitions.cloneShard;

    expect(clone.deathSpawn).toEqual({ kind: 'cloneShard', count: 2 });
    expect(shard.deathSpawn).toBeUndefined();
    expect(spire.enemyIds).not.toContain('cloneShard');
    expect(shard.role).toBe('normal');
  });

  it('gives the Antichronicler a mirror action in the last two phases', () => {
    expect(bossScript.title).toBe('АНТИХРОНИКЁР');
    expect(bossScript.phases.map((phase) => phase.threshold)).toEqual([1, 0.66, 0.33]);
    expect(bossScript.phases[0].actions).toEqual(['slam']);
    expect(bossScript.phases[1].actions).toContain('mirror');
    expect(bossScript.phases[2].actions).toContain('mirror');
    expect(bossScript.phases[1].mirror).toEqual({ telegraph: 1, lifetime: 9, power: 0.75 });
    expect(bossScript.phases[2].mirror?.power).toBe(1);
  });

  it('extends the run and the depth tables to three biomes', () => {
    expect(runStructure.biomesPerRun).toBe(3);
    expect(runStructure.totalRooms).toBe(12);
    expect(runEndConfig.depthRoomsTotal).toBe(runStructure.totalRooms);
    expect(depthNumerals).toHaveLength(runStructure.totalRooms);
    expect(depthNumerals[11]).toBe('XII');
    expect(runEndConfig.victorySubtitle).toBe('ШПИЛЬ ПАЛ');
    expect(biomeIdForRoom(8)).toBe('spire');
    expect(biomeIdForRoom(11)).toBe('spire');
  });

  it('ships a procedural track for the spire', () => {
    expect(biomeMusicTrack('spire')).toBe('spire');
    expect(musicTracks.spire.id).toBe('spire');
    expect(musicTracks.spire.rootMidi).toBeGreaterThan(0);
  });
});

describe('biome 3 validation', () => {
  it('accepts the shipped content', () => {
    expect(findContentIssues()).toEqual([]);
  });

  it('rejects a death spawn that names an unknown enemy', () => {
    const broken = {
      ...clone,
      deathSpawn: { kind: 'missingShard', count: 2 },
    } as unknown as EnemyDefinition;

    expect(issuesOf(withEnemy('spireClone', broken))).toContain(
      'enemies.spireClone.deathSpawn.kind: unknown enemy "missingShard"',
    );
  });

  it('rejects a death spawn of a boss or an empty count', () => {
    const bossSpawn = {
      ...clone,
      deathSpawn: { kind: 'antichronicler', count: 1 },
    } as unknown as EnemyDefinition;
    const emptySpawn = {
      ...clone,
      deathSpawn: { kind: 'cloneShard', count: 0 },
    } as unknown as EnemyDefinition;

    expect(issuesOf(withEnemy('spireClone', bossSpawn))).toContain(
      'enemies.spireClone.deathSpawn.kind: a corpse must not spawn a boss',
    );
    expect(issuesOf(withEnemy('spireClone', emptySpawn))).toContain(
      'enemies.spireClone.deathSpawn.count: must be >= 1',
    );
  });

  it('rejects a mirror action without its spec', () => {
    const broken = bossWithPhase(1, (phase) => ({
      ...phase,
      mirror: undefined,
    }));

    expect(issuesOf(withEnemy('antichronicler', broken))).toContain(
      'enemies.antichronicler.boss.phases[1].mirror: is required when the action cycle includes mirror',
    );
  });

  it('rejects a broken mirror lifetime or power', () => {
    const noLifetime = bossWithPhase(1, (phase) => ({
      ...phase,
      mirror: { ...phase.mirror, lifetime: 0 },
    }));
    const negativePower = bossWithPhase(2, (phase) => ({
      ...phase,
      mirror: { ...phase.mirror, power: -1 },
    }));

    expect(issuesOf(withEnemy('antichronicler', noLifetime))).toContain(
      'enemies.antichronicler.boss.phases[1].mirror.lifetime: must be > 0',
    );
    expect(issuesOf(withEnemy('antichronicler', negativePower))).toContain(
      'enemies.antichronicler.boss.phases[2].mirror.power: must be >= 0',
    );
  });

  it('rejects an unknown arena pattern', () => {
    const broken = {
      ...spire,
      arena: { ...spire.arena, pattern: 'sand' },
    } as unknown as BiomeDefinition;

    expect(issuesOf(withBiome(broken))).toContain(
      'biomes.testBiome.arena.pattern: unknown arena pattern sand',
    );
  });
});
