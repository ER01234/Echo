import { describe, expect, it } from 'vitest';
import { enemyDefinitions } from '../../src/data/enemies';
import { simConfig } from '../../src/data/sim';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function makeWorld(seed = 42): World {
  return new World({ seed });
}

function makePlayer(world: World) {
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

function advanceUntil(world: World, predicate: () => boolean, maxSteps = 900): void {
  for (let i = 0; i < maxSteps; i += 1) {
    if (predicate()) {
      return;
    }

    world.step();
  }

  throw new Error(`condition was not met within ${maxSteps} steps`);
}

function stepSeconds(world: World, seconds: number): void {
  const steps = Math.round(seconds / DT);

  for (let i = 0; i < steps; i += 1) {
    world.step();
  }
}

describe('mire enemies', () => {
  it('keeps the Root in place while it fires spores', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const root = spawnEnemy(world, 'mireRoot', player.entity.x + 200, player.entity.y);

    if (root === null) {
      throw new Error('expected a root');
    }

    const { x, y } = root.entity;

    root.attackCooldownFor = 0;
    stepSeconds(world, 1);

    expect(root.entity.x).toBeCloseTo(x, 9);
    expect(root.entity.y).toBeCloseTo(y, 9);
    expect(world.enemyProjectiles).toHaveLength(1);
    expect(world.enemyProjectiles[0]?.color).toBe(enemyDefinitions.mireRoot.color);
  });

  it('makes the Frog telegraph a leap and then burst forward', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const frog = spawnEnemy(world, 'mireFrog', player.entity.x + 220, player.entity.y);

    if (frog === null) {
      throw new Error('expected a frog');
    }

    frog.attackCooldownFor = 0;
    world.step();

    expect(frog.phase).toBe('windup');
    expect(frog.windupTotal).toBe(enemyDefinitions.mireFrog.attack?.telegraph);

    advanceUntil(world, () => frog.phase === 'charge');

    expect(frog.entity.vx).toBeCloseTo(-(enemyDefinitions.mireFrog.attack?.speed ?? 0), 9);

    advanceUntil(world, () => frog.phase === 'chase');

    expect(frog.entity.vx).toBe(0);
  });

  it('makes the Spitter keep its distance instead of closing in', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const spitter = spawnEnemy(world, 'spitter', player.entity.x + 300, player.entity.y);

    if (spitter === null) {
      throw new Error('expected a spitter');
    }

    spitter.attackCooldownFor = 0;
    stepSeconds(world, 0.1);

    expect(spitter.phase).toBe('windup');

    advanceUntil(world, () => spitter.phase === 'chase');

    expect(world.enemyProjectiles).toHaveLength(1);
    expect(world.enemyProjectiles[0]?.entity.vx).toBeLessThan(0);
  });
});

describe('flood eggs', () => {
  it('hatches into a brood after the incubation telegraph, without loot', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const egg = spawnEnemy(world, 'spawnEgg', player.entity.x + 500, player.entity.y);

    if (egg === null) {
      throw new Error('expected an egg');
    }

    world.step();

    expect(egg.phase).toBe('windup');
    expect(egg.windupTotal).toBe(enemyDefinitions.spawnEgg.attack?.telegraph);

    advanceUntil(world, () => !world.enemies.includes(egg));

    const gnats = world.enemies.filter((enemy) => enemy.kind === 'gnatSwarm');

    expect(gnats).toHaveLength(enemyDefinitions.spawnEgg.attack?.kind === 'hatch' ? 3 : 0);
    expect(world.shards).toHaveLength(0);
  });

  it('hatches even when the player is far away', () => {
    const world = makeWorld();
    makePlayer(world);
    const egg = spawnEnemy(world, 'spawnEgg', 100, 100);

    if (egg === null) {
      throw new Error('expected an egg');
    }

    world.step();

    expect(egg.phase).toBe('windup');
    expect(egg.attackCooldownFor).toBe(0);
  });

  it('does not hatch when the player destroys it first', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const egg = spawnEnemy(world, 'spawnEgg', player.entity.x + 200, player.entity.y);

    if (egg === null) {
      throw new Error('expected an egg');
    }

    damageEnemy(world, egg.entity, enemyDefinitions.spawnEgg.hp);
    stepSeconds(world, 4);

    expect(world.enemies).toHaveLength(0);
    expect(world.shards).toHaveLength(1);
  });
});

describe('toxic corpses', () => {
  it('leaves a damaging pool where a Rotter dies', () => {
    const world = makeWorld();
    makePlayer(world);
    const rotter = spawnEnemy(world, 'rotter', 600, 500);

    if (rotter === null) {
      throw new Error('expected a rotter');
    }

    damageEnemy(world, rotter.entity, enemyDefinitions.rotter.hp);

    expect(world.hazards).toHaveLength(1);
    expect(world.hazards[0]?.color).toBe('poison');
    expect(world.hazards[0]?.x).toBeCloseTo(600, 6);
    expect(world.hazards[0]?.y).toBeCloseTo(500, 6);
  });

  it('leaves a pool when the Rotter explodes on its own', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const rotter = spawnEnemy(world, 'rotter', player.entity.x + 70, player.entity.y);

    if (rotter === null) {
      throw new Error('expected a rotter');
    }

    rotter.attackCooldownFor = 0;
    advanceUntil(world, () => world.hazards.length > 0);

    expect(world.enemies).not.toContain(rotter);
    expect(player.entity.hp).toBeLessThan(100);
  });

  it('does not leave a pool for a clean corpse', () => {
    const world = makeWorld();
    makePlayer(world);
    const crawler = spawnEnemy(world, 'crawler', 600, 500);

    if (crawler === null) {
      throw new Error('expected a crawler');
    }

    damageEnemy(world, crawler.entity, enemyDefinitions.crawler.hp);

    expect(world.hazards).toHaveLength(0);
  });
});
