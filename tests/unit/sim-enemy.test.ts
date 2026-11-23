import { describe, expect, it } from 'vitest';
import { enemyDefinitions, enemyRing } from '../../src/data/enemies';
import { simConfig } from '../../src/data/sim';
import { despawnEnemy, spawnEnemy, spawnEnemyRing, updateEnemies } from '../../src/sim/enemy';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { Team, World } from '../../src/sim/world';

function makeWorld(maxEntities?: number): World {
  return new World(maxEntities === undefined ? { seed: 42 } : { seed: 42, maxEntities });
}

function makePlayer(world: World) {
  const player = createPlayer(world);

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

describe('enemy definitions', () => {
  it('describes the Crawler with positive combat values', () => {
    const crawler = enemyDefinitions.crawler;

    expect(crawler.id).toBe('crawler');
    expect(crawler.name).toBe('Ползун');
    expect(crawler.hp).toBeGreaterThan(0);
    expect(crawler.speed).toBeGreaterThan(0);
    expect(crawler.radius).toBeGreaterThan(0);
    expect(enemyRing.count).toBe(150);
  });
});

describe('spawnEnemy', () => {
  it('creates an enemy entity registered for chase updates', () => {
    const world = makeWorld();
    const enemy = spawnEnemy(world, 'crawler', 100, 200);

    expect(enemy).not.toBeNull();
    expect(enemy?.entity.kind).toBe('enemy');
    expect(enemy?.entity.team).toBe(Team.Enemy);
    expect(enemy?.entity.hp).toBe(enemyDefinitions.crawler.hp);
    expect(enemy?.entity.maxHp).toBe(enemyDefinitions.crawler.hp);
    expect(enemy?.entity.radius).toBe(enemyDefinitions.crawler.radius);
    expect(enemy?.speed).toBe(enemyDefinitions.crawler.speed);
    expect(world.enemies).toHaveLength(1);
    expect(world.activeCount).toBe(1);
  });

  it('returns null when the entity pool is exhausted', () => {
    const world = makeWorld(1);

    expect(spawnEnemy(world, 'crawler', 10, 10)).not.toBeNull();
    expect(spawnEnemy(world, 'crawler', 20, 20)).toBeNull();
    expect(world.enemies).toHaveLength(1);
  });

  it('reuses a freed pool slot after despawn', () => {
    const world = makeWorld(2);
    const first = spawnEnemy(world, 'crawler', 10, 10);

    if (first === null) {
      throw new Error('expected the first enemy');
    }

    const firstId = first.entity.id;
    despawnEnemy(world, first);

    const second = spawnEnemy(world, 'crawler', 30, 30);

    expect(second?.entity).toBe(first.entity);
    expect(second?.entity.id).toBe(firstId + 1);
    expect(world.activeCount).toBe(1);
  });
});

describe('spawnEnemyRing', () => {
  it('spawns the configured number of enemies', () => {
    const world = makeWorld();

    const spawned = spawnEnemyRing(world, 'crawler');

    expect(spawned).toHaveLength(enemyRing.count);
    expect(world.enemies).toHaveLength(enemyRing.count);
    expect(world.activeCount).toBe(enemyRing.count);
    expect(spawned.every((enemy) => enemy.entity.active)).toBe(true);
  });

  it('places every enemy on the arena border ring', () => {
    const world = makeWorld();
    const halfWidth = world.arenaWidth / 2 - enemyRing.inset;
    const halfHeight = world.arenaHeight / 2 - enemyRing.inset;
    const centreX = world.arenaWidth / 2;
    const centreY = world.arenaHeight / 2;

    for (const enemy of spawnEnemyRing(world, 'crawler', 16)) {
      const relativeX = Math.abs(enemy.entity.x - centreX) / halfWidth;
      const relativeY = Math.abs(enemy.entity.y - centreY) / halfHeight;

      expect(Math.max(relativeX, relativeY)).toBeCloseTo(1, 9);
      expect(enemy.entity.x).toBeGreaterThanOrEqual(enemy.entity.radius);
      expect(enemy.entity.x).toBeLessThanOrEqual(world.arenaWidth - enemy.entity.radius);
    }
  });

  it('covers all four quadrants around the arena', () => {
    const world = makeWorld();
    const centreX = world.arenaWidth / 2;
    const centreY = world.arenaHeight / 2;
    const enemies = spawnEnemyRing(world, 'crawler', 16);

    const quadrants = new Set(
      enemies.map(
        (enemy) =>
          `${enemy.entity.x < centreX ? 'left' : 'right'}-${
            enemy.entity.y < centreY ? 'top' : 'bottom'
          }`,
      ),
    );

    expect(quadrants.size).toBe(4);
  });

  it('is reproducible for the same seed', () => {
    const first = spawnEnemyRing(makeWorld(), 'crawler', 24).map(
      (enemy) => `${enemy.entity.x.toFixed(9)},${enemy.entity.y.toFixed(9)}`,
    );
    const second = spawnEnemyRing(makeWorld(), 'crawler', 24).map(
      (enemy) => `${enemy.entity.x.toFixed(9)},${enemy.entity.y.toFixed(9)}`,
    );

    expect(first).toEqual(second);
  });

  it('changes with the seed', () => {
    const first = spawnEnemyRing(makeWorld(), 'crawler', 24).map(
      (enemy) => `${enemy.entity.x.toFixed(6)},${enemy.entity.y.toFixed(6)}`,
    );
    const second = spawnEnemyRing(new World({ seed: 43 }), 'crawler', 24).map(
      (enemy) => `${enemy.entity.x.toFixed(6)},${enemy.entity.y.toFixed(6)}`,
    );

    expect(first).not.toEqual(second);
  });

  it('stops at the pool limit', () => {
    const world = makeWorld(5);
    const spawned = spawnEnemyRing(world, 'crawler', 10);

    expect(spawned).toHaveLength(5);
    expect(world.enemies).toHaveLength(5);
    expect(world.activeCount).toBe(5);
  });

  it('rejects invalid counts', () => {
    const world = makeWorld();

    expect(() => spawnEnemyRing(world, 'crawler', 0)).toThrow(/positive integer/);
    expect(() => spawnEnemyRing(world, 'crawler', -3)).toThrow(/positive integer/);
    expect(() => spawnEnemyRing(world, 'crawler', 2.5)).toThrow(/positive integer/);
  });
});

describe('updateEnemies', () => {
  it('chases the player at the enemy speed', () => {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnEnemy(world, 'crawler', 100, 600);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    world.step();

    expect(enemy.entity.vx).toBeCloseTo(enemyDefinitions.crawler.speed, 10);
    expect(enemy.entity.vy).toBe(0);

    for (let i = 0; i < 59; i += 1) {
      world.step();
    }

    expect(enemy.entity.x).toBeCloseTo(
      100 + enemyDefinitions.crawler.speed * (simConfig.fixedStep * 60),
      6,
    );
  });

  it('normalises diagonal chase velocity', () => {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnEnemy(world, 'crawler', 830, 640);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    world.step();

    expect(enemy.entity.vx).toBeCloseTo(-enemyDefinitions.crawler.speed * 0.6, 10);
    expect(enemy.entity.vy).toBeCloseTo(-enemyDefinitions.crawler.speed * 0.8, 10);
    expect(Math.hypot(enemy.entity.vx, enemy.entity.vy)).toBeCloseTo(
      enemyDefinitions.crawler.speed,
      10,
    );
  });

  it('stops when the enemy sits exactly on the player', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const enemy = spawnEnemy(world, 'crawler', player.entity.x, player.entity.y);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    updateEnemies(world);

    expect(enemy.entity.vx).toBe(0);
    expect(enemy.entity.vy).toBe(0);
  });

  it('stands still without a player', () => {
    const world = makeWorld();
    const enemy = spawnEnemy(world, 'crawler', 100, 100);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    enemy.entity.vx = 50;
    enemy.entity.vy = 50;
    world.step();

    expect(enemy.entity.vx).toBe(0);
    expect(enemy.entity.vy).toBe(0);
  });

  it('stands still after the player dies', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const enemy = spawnEnemy(world, 'crawler', 100, 100);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    damagePlayer(player, 1000);
    world.step();

    expect(enemy.entity.vx).toBe(0);
    expect(enemy.entity.vy).toBe(0);
  });
});

describe('despawnEnemy', () => {
  it('removes the enemy and frees its slot', () => {
    const world = makeWorld();
    const enemy = spawnEnemy(world, 'crawler', 10, 10);

    if (enemy === null) {
      throw new Error('expected an enemy');
    }

    expect(despawnEnemy(world, enemy)).toBe(true);
    expect(enemy.entity.active).toBe(false);
    expect(world.enemies).toHaveLength(0);
    expect(world.activeCount).toBe(0);
    expect(despawnEnemy(world, enemy)).toBe(false);
  });
});
