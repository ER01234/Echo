import { describe, expect, it } from 'vitest';
import { enemyDefinitions } from '../../src/data/enemies';
import type { EnemyId } from '../../src/data/enemies';
import {
  FACING_ROTATION_OFFSET,
  findSilhouetteIssues,
  silhouetteDefinitions,
  silhouetteFor,
} from '../../src/data/silhouettes';
import type {
  SilhouetteDefinition,
  SilhouettePart,
  SilhouetteRing,
} from '../../src/data/silhouettes';

const crawler = silhouetteFor('crawler');

function broken(overrides: Partial<SilhouetteDefinition>): SilhouetteDefinition {
  return { ...crawler, ...overrides };
}

function withParts(parts: readonly SilhouettePart[]): SilhouetteDefinition {
  return { ...crawler, parts };
}

function issuesOf(definition: SilhouetteDefinition): string {
  return findSilhouetteIssues({ test: definition })
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join('\n');
}

const normalIds: readonly EnemyId[] = [
  'crawler',
  'rat',
  'archer',
  'shieldbearer',
  'bomber',
  'ghost',
  'mireSlug',
  'spitter',
  'mireFrog',
  'gnatSwarm',
  'rotter',
  'mireRoot',
  'spawnEgg',
  'spireKnight',
  'spireMage',
  'spireDrone',
  'spireClone',
  'cloneShard',
  'spireSpark',
  'spireKeeper',
];

describe('silhouette data', () => {
  it('covers every enemy, elite and boss in the registry', () => {
    for (const enemyId of Object.keys(enemyDefinitions) as EnemyId[]) {
      expect(silhouetteDefinitions[enemyId], enemyId).toBeDefined();
    }

    expect(Object.keys(silhouetteDefinitions).sort()).toEqual(Object.keys(enemyDefinitions).sort());
    expect(silhouetteFor('stoneGuardian').size).toBe(160);
  });

  it('passes its own validation with the shipped recipes', () => {
    expect(findSilhouetteIssues()).toEqual([]);
  });

  it('keeps the design box proportional to the enemy role', () => {
    for (const enemyId of normalIds) {
      const definition = silhouetteFor(enemyId);

      expect(definition.size, enemyId).toBeGreaterThanOrEqual(40);
      expect(definition.size, enemyId).toBeLessThan(160);
      expect(definition.bodyRadius, enemyId).toBeGreaterThan(0);
      expect(definition.bodyRadius, enemyId).toBeLessThanOrEqual(definition.size / 2);
    }

    expect(silhouetteFor('stoneGuardian').size).toBeGreaterThan(silhouetteFor('ruinWarden').size);
    expect(silhouetteFor('mireMother').size).toBeGreaterThan(silhouetteFor('bogElder').size);
  });

  it('rotates exactly the four directional enemies toward their target', () => {
    const directional = (Object.keys(silhouetteDefinitions) as EnemyId[])
      .filter((enemyId) => silhouetteFor(enemyId).orientation === 'facing')
      .sort();

    expect(directional).toEqual(['archer', 'mireFrog', 'mireRoot', 'shieldbearer', 'spireKnight']);
    expect(FACING_ROTATION_OFFSET).toBeCloseTo(Math.PI / 2, 9);
  });

  it('gives every boss a decorative ring', () => {
    for (const bossId of ['stoneGuardian', 'mireMother', 'antichronicler'] as const) {
      const ring = silhouetteFor(bossId).ring;

      expect(ring, bossId).toBeDefined();
      expect(ring?.radius, bossId).toBeGreaterThan(40);
    }
  });
});

describe('silhouette validation', () => {
  it('rejects an empty or oversized body radius', () => {
    expect(issuesOf(broken({ size: 0 }))).toContain(
      'silhouettes.test.size: must be between 16 and 512',
    );
    expect(issuesOf(broken({ bodyRadius: 0 }))).toContain(
      'silhouettes.test.bodyRadius: must be > 0',
    );
    expect(issuesOf(broken({ bodyRadius: 100 }))).toContain(
      'silhouettes.test.bodyRadius: must fit inside the design box',
    );
  });

  it('rejects a recipe without parts', () => {
    expect(issuesOf(broken({ parts: [] }))).toContain(
      'silhouettes.test.parts: must list at least one shape',
    );
  });

  it('rejects an unknown or out-of-range paint', () => {
    expect(
      issuesOf(withParts([{ shape: 'circle', cx: 32, cy: 32, radius: 10, fill: 'neon' as never }])),
    ).toContain('silhouettes.test.parts[0].fill: unknown palette colour neon');

    expect(
      issuesOf(
        withParts([{ shape: 'circle', cx: 32, cy: 32, radius: 10, fill: 'text', alpha: 2 }]),
      ),
    ).toContain('silhouettes.test.parts[0].alpha: must be between 0 and 1');
  });

  it('rejects a stroke without a width', () => {
    expect(
      issuesOf(withParts([{ shape: 'circle', cx: 32, cy: 32, radius: 10, stroke: 'line' }])),
    ).toContain('silhouettes.test.parts[0].strokeWidth: must be > 0 when stroke is set');
  });

  it('rejects a polygon that cannot be filled', () => {
    expect(
      issuesOf(
        withParts([
          {
            shape: 'polygon',
            fill: 'steel',
            points: [
              [10, 10],
              [20, 20],
            ],
          },
        ]),
      ),
    ).toContain('silhouettes.test.parts[0].points: must list at least three points');
  });

  it('rejects a point outside the design box', () => {
    expect(
      issuesOf(
        withParts([
          {
            shape: 'polygon',
            fill: 'steel',
            points: [
              [0, 0],
              [500, 10],
              [10, 10],
            ],
          },
        ]),
      ),
    ).toContain('silhouettes.test.parts[0].points[1][0]: must be inside the design box (0..68)');
  });

  it('rejects a line without points, width or colour', () => {
    expect(
      issuesOf(withParts([{ shape: 'line', stroke: 'line', points: [[0, 0]], width: 2 }])),
    ).toContain('silhouettes.test.parts[0].points: must list at least two points');

    expect(
      issuesOf(
        withParts([
          {
            shape: 'line',
            stroke: 'line',
            points: [
              [0, 0],
              [10, 10],
            ],
            width: 0,
          },
        ]),
      ),
    ).toContain('silhouettes.test.parts[0].width: must be > 0');

    expect(
      issuesOf(
        withParts([
          {
            shape: 'line',
            points: [
              [0, 0],
              [10, 10],
            ],
            width: 2,
          },
        ]),
      ),
    ).toContain('silhouettes.test.parts[0].stroke: a line needs a stroke colour');
  });

  it('rejects a broken boss ring', () => {
    const baseRing = crawler.ring;

    expect(baseRing).toBeUndefined();

    const ring = (overrides: Partial<SilhouetteRing>): SilhouetteDefinition => ({
      ...crawler,
      ring: { radius: 30, color: 'poison', width: 3, ...overrides },
    });

    expect(issuesOf(ring({ radius: 0 }))).toContain('silhouettes.test.ring.radius: must be > 0');
    expect(issuesOf(ring({ width: 0 }))).toContain('silhouettes.test.ring.width: must be > 0');
    expect(issuesOf(ring({ color: 'neon' as never }))).toContain(
      'silhouettes.test.ring.color: unknown palette colour neon',
    );
    expect(issuesOf(ring({ radius: 100 }))).toContain(
      'silhouettes.test.ring.radius: must fit the design box',
    );
  });
});
