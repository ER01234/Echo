import { describe, expect, it } from 'vitest';
import { biomeDefinitions } from '../../src/data/biomes';
import { enemyDefinitions } from '../../src/data/enemies';
import { roomConfig } from '../../src/data/room';
import { simConfig } from '../../src/data/sim';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { spawnEnemyProjectile } from '../../src/sim/enemy-projectile';
import { createPlayer } from '../../src/sim/player';
import { generateWave } from '../../src/sim/room';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function makeWorld(): World {
  return new World({ seed: 42 });
}

function makePlayer(world: World) {
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

/** Step until `predicate` is true, including the step that changes the state. */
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

describe('bestiary coverage', () => {
  it('ships six normal enemies and one elite per biome', () => {
    for (const biome of Object.values(biomeDefinitions)) {
      expect(biome.enemyIds, biome.id).toHaveLength(6);

      for (const enemyId of biome.enemyIds) {
        expect(enemyDefinitions[enemyId].role, `${biome.id}/${enemyId}`).toBe('normal');
      }

      expect(biome.eliteIds, biome.id).toHaveLength(1);
      expect(enemyDefinitions[biome.eliteIds[0]].role, biome.id).toBe('elite');
    }
  });

  it('gives every biome enemy its own silhouette colour', () => {
    for (const biome of Object.values(biomeDefinitions)) {
      const ids = [...biome.enemyIds, ...biome.eliteIds];
      const colors = new Set(ids.map((enemyId) => enemyDefinitions[enemyId].color));

      expect(colors.size, biome.id).toBe(ids.length);
    }
  });

  it('introduces every biome enemy across its room recipe', () => {
    for (const biome of Object.values(biomeDefinitions)) {
      const plan = generateWave(0, 42, biome.id);
      const kinds = new Set(plan.spawns.flatMap((wave) => wave.groups.map((group) => group.kind)));

      for (const enemyId of biome.enemyIds) {
        expect(kinds.has(enemyId), `${biome.id} never spawns ${enemyId}`).toBe(true);
      }

      const eliteWave = plan.spawns[roomConfig.eliteWaveIndex]?.groups.map((group) => group.kind);

      for (const eliteId of biome.eliteIds) {
        expect(eliteWave, `${biome.id} elite wave`).toContain(eliteId);
      }
    }
  });
});

describe('Archer telegraph and projectile', () => {
  it('freezes for the wind-up, then fires at the snapshotted target', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const archer = spawnEnemy(world, 'archer', player.entity.x + 300, player.entity.y);

    if (archer === null) {
      throw new Error('expected an archer');
    }

    archer.attackCooldownFor = 0;
    world.step();

    expect(archer.phase).toBe('windup');
    expect(archer.windupTotal).toBe(enemyDefinitions.archer.attack?.telegraph);
    expect(archer.targetX).toBe(player.entity.x);
    expect(archer.targetY).toBe(player.entity.y);
    expect(world.enemyProjectiles).toHaveLength(0);

    stepSeconds(world, 0.5);

    expect(archer.phase).toBe('windup');
    expect(world.enemyProjectiles).toHaveLength(0);

    advanceUntil(world, () => archer.phase !== 'windup');

    expect(archer.phase).toBe('chase');
    expect(archer.attackCooldownFor).toBeGreaterThan(0);
    expect(world.enemyProjectiles).toHaveLength(1);
    expect(world.enemyProjectiles[0]?.entity.vx).toBeLessThan(0);
  });
});

describe('enemy projectiles', () => {
  it('damages the player and is consumed on impact', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnEnemyProjectile(world, {
      x: player.entity.x + 80,
      y: player.entity.y,
      dirX: -1,
      dirY: 0,
      speed: 260,
      radius: 5,
      damage: 6,
      lifetime: 3,
      color: 'slow',
    });

    advanceUntil(world, () => player.entity.hp < 100);

    expect(player.entity.hp).toBe(94);
    expect(world.enemyProjectiles).toHaveLength(0);
  });
});

describe('Bomber fuse', () => {
  it('telegraphs, then explodes, damages and kills itself', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const bomber = spawnEnemy(world, 'bomber', player.entity.x + 60, player.entity.y);

    if (bomber === null) {
      throw new Error('expected a bomber');
    }

    bomber.attackCooldownFor = 0;
    world.step();

    expect(bomber.phase).toBe('windup');
    expect(bomber.windupTotal).toBe(enemyDefinitions.bomber.attack?.telegraph);

    stepSeconds(world, 0.8);

    expect(bomber.phase).toBe('windup');
    expect(player.entity.hp).toBe(100);

    advanceUntil(world, () => !world.enemies.includes(bomber));

    expect(player.entity.hp).toBe(82);
    expect(world.shards).toHaveLength(1);
    expect(world.effects).toHaveLength(1);
    expect(world.effects[0]?.color).toBe('danger');
  });
});

describe('Shieldbearer shield', () => {
  it('reduces frontal damage and takes full damage from behind', () => {
    const world = makeWorld();
    const guard = spawnEnemy(world, 'shieldbearer', 400, 600);

    if (guard === null) {
      throw new Error('expected a shieldbearer');
    }

    guard.facing = 0;

    const frontal = damageEnemy(world, guard.entity, 10, { sourceX: 500, sourceY: 600 });
    const behind = damageEnemy(world, guard.entity, 10, { sourceX: 300, sourceY: 600 });

    expect(frontal).toBeCloseTo(4, 9);
    expect(behind).toBeCloseTo(10, 9);
    expect(guard.entity.hp).toBeCloseTo(enemyDefinitions.shieldbearer.hp - 14, 9);
  });

  it('ignores the shield when damage has no origin (DoT, blasts)', () => {
    const world = makeWorld();
    const guard = spawnEnemy(world, 'shieldbearer', 400, 600);

    if (guard === null) {
      throw new Error('expected a shieldbearer');
    }

    guard.facing = 0;

    expect(damageEnemy(world, guard.entity, 10)).toBeCloseTo(10, 9);
  });
});

describe('Shieldbearer charge', () => {
  it('telegraphs, then bursts along the locked direction', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const guard = spawnEnemy(world, 'shieldbearer', player.entity.x + 200, player.entity.y);

    if (guard === null) {
      throw new Error('expected a shieldbearer');
    }

    guard.attackCooldownFor = 0;
    world.step();

    expect(guard.phase).toBe('windup');
    expect(guard.targetX).toBeLessThan(guard.entity.x);

    advanceUntil(world, () => guard.phase === 'charge');

    expect(guard.entity.vx).toBeCloseTo(-enemyDefinitions.shieldbearer.attack?.speed, 9);

    advanceUntil(world, () => guard.phase === 'chase');

    expect(guard.entity.vx).toBe(0);
  });
});

describe('Ghost blink', () => {
  it('warns, then teleports next to the player', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const ghost = spawnEnemy(world, 'ghost', player.entity.x + 300, player.entity.y);

    if (ghost === null) {
      throw new Error('expected a ghost');
    }

    ghost.attackCooldownFor = 0;
    world.step();

    expect(ghost.phase).toBe('windup');
    expect(ghost.targetX).toBe(player.entity.x + 60);

    advanceUntil(world, () => ghost.phase === 'chase');

    expect(ghost.entity.x).toBeCloseTo(player.entity.x + 60, 6);
    expect(ghost.entity.y).toBeCloseTo(player.entity.y, 6);
    expect(world.effects).toHaveLength(2);
  });
});

describe('Elite slam', () => {
  it('telegraphs a ground slam and damages the player inside it', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const elite = spawnEnemy(world, 'ruinWarden', player.entity.x + 100, player.entity.y);

    if (elite === null) {
      throw new Error('expected the elite');
    }

    elite.attackCooldownFor = 0;
    world.step();

    expect(elite.phase).toBe('windup');
    expect(elite.windupTotal).toBe(enemyDefinitions.ruinWarden.attack?.telegraph);

    advanceUntil(world, () => player.entity.hp < 100);

    expect(player.entity.hp).toBe(86);
    expect(world.enemies).toContain(elite);
    expect(world.effects[0]?.color).toBe('danger');
  });
});
