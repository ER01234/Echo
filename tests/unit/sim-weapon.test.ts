import { describe, expect, it } from 'vitest';
import { shardDrop } from '../../src/data/loot';
import { playerStats } from '../../src/data/player';
import { simConfig } from '../../src/data/sim';
import { weaponDefinitions } from '../../src/data/weapons';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { spawnShard } from '../../src/sim/pickup';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { spawnProjectile } from '../../src/sim/projectile';
import { StatBlock } from '../../src/sim/stat-block';
import { World } from '../../src/sim/world';

function makeWorld(maxEntities?: number): World {
  return new World(maxEntities === undefined ? { seed: 7 } : { seed: 7, maxEntities });
}

function makePlayer(world: World, stats?: StatBlock) {
  const player = createPlayer(world, stats === undefined ? {} : { stats });

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

function spawnAt(world: World, x: number, y: number, hp?: number) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected a spawnable enemy');
  }

  if (hp !== undefined) {
    enemy.entity.hp = hp;
    enemy.entity.maxHp = hp;
  }

  return enemy;
}

describe('weapon definitions', () => {
  it('describes the Spark Wand with positive values', () => {
    const wand = weaponDefinitions.sparkWand;

    expect(wand.id).toBe('sparkWand');
    expect(wand.name).toBe('Искровой жезл');
    expect(wand.damageMultiplier).toBeGreaterThan(0);
    expect(wand.projectileSpeed).toBeGreaterThan(0);
    expect(wand.projectileRadius).toBeGreaterThan(0);
    expect(wand.projectileLifetime).toBeGreaterThan(0);
    expect(wand.aimRange).toBeGreaterThan(0);
  });
});

describe('auto-aim', () => {
  it('fires at the nearest enemy in range', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    spawnAt(world, 500, 600);
    spawnAt(world, 880, 600);

    world.step();

    expect(world.projectiles).toHaveLength(1);
    expect(world.projectiles[0].entity.vx).toBeGreaterThan(0);
    expect(world.projectiles[0].entity.vy).toBe(0);
    expect(world.projectiles[0].entity.x).toBeGreaterThan(player.entity.x);
  });

  it('does not fire without enemies', () => {
    const world = makeWorld();
    makePlayer(world);

    for (let i = 0; i < 10; i += 1) {
      world.step();
    }

    expect(world.projectiles).toHaveLength(0);
  });

  it('ignores enemies outside the aim range', () => {
    const world = makeWorld();
    makePlayer(world);
    const range = weaponDefinitions.sparkWand.aimRange;
    spawnAt(world, 800 + range + 20, 600);

    world.step();

    expect(world.projectiles).toHaveLength(0);
  });

  it('fires once an enemy is inside the aim range', () => {
    const world = makeWorld();
    makePlayer(world);
    const range = weaponDefinitions.sparkWand.aimRange;
    spawnAt(world, 800 + range - 20, 600);

    world.step();

    expect(world.projectiles).toHaveLength(1);
  });

  it('does not fire after the player dies', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    spawnAt(world, 900, 600);

    damagePlayer(player, 1000);
    world.step();

    expect(world.projectiles).toHaveLength(0);
  });
});

describe('attack cooldown', () => {
  it('waits 1 / attackSpeed between shots', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    spawnAt(world, 900, 600, 1000);

    world.step();
    expect(world.projectiles).toHaveLength(1);
    expect(player.weapons[0].cooldown).toBeCloseTo(1 / playerStats.attackSpeed, 10);

    for (let i = 0; i < 29; i += 1) {
      world.step();
    }

    expect(player.weapons[0].cooldown).toBeGreaterThan(0);

    world.step();
    expect(player.weapons[0].cooldown).toBeCloseTo(1 / playerStats.attackSpeed, 10);
  });

  it('does not fire when the entity pool cannot hold a projectile', () => {
    const world = makeWorld(2);
    makePlayer(world);
    spawnAt(world, 900, 600);

    expect(world.spawn('enemy', 10, 10)).toBeNull();
    expect(world.capacity).toBe(2);
    expect(world.activeCount).toBe(2);

    world.step();

    expect(world.projectiles).toHaveLength(0);
  });
});

describe('projectiles', () => {
  it('spawns into the projectile list with the configured speed', () => {
    const world = makeWorld();
    makePlayer(world);
    spawnAt(world, 900, 600);

    world.step();

    const projectile = world.projectiles[0];

    expect(projectile.entity.kind).toBe('projectile');
    expect(projectile.entity.radius).toBe(weaponDefinitions.sparkWand.projectileRadius);
    expect(Math.hypot(projectile.entity.vx, projectile.entity.vy)).toBeCloseTo(
      weaponDefinitions.sparkWand.projectileSpeed,
      10,
    );
    expect(projectile.lifeLeft).toBeLessThanOrEqual(weaponDefinitions.sparkWand.projectileLifetime);
  });

  it('expires after its lifetime when nothing is hit', () => {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnAt(world, 1500, 600);

    world.step();
    expect(world.projectiles).toHaveLength(1);

    world.despawn(enemy.entity);
    world.enemies.splice(0, 1);

    const lifetimeSteps = Math.ceil(
      weaponDefinitions.sparkWand.projectileLifetime / simConfig.fixedStep,
    );

    for (let i = 0; i < lifetimeSteps + 1; i += 1) {
      world.step();
    }

    expect(world.projectiles).toHaveLength(0);
  });

  it('hits an enemy and applies rolled damage', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const enemy = spawnAt(world, 900, 600, 1000);

    player.weapons[0].cooldown = 10;

    spawnProjectile(world, {
      x: 880,
      y: 600,
      dirX: 1,
      dirY: 0,
      speed: 520,
      radius: 5,
      damage: 10,
      lifetime: 1,
      pierce: 0,
    });

    for (let i = 0; i < 5; i += 1) {
      world.step();
    }

    expect(enemy.entity.hp).toBeCloseTo(990, 6);
    expect(world.projectiles).toHaveLength(0);
  });

  it('kills an enemy and drops one shard', () => {
    const world = makeWorld();
    makePlayer(world);
    spawnAt(world, 900, 600);

    for (let i = 0; i < 40; i += 1) {
      world.step();
    }

    expect(world.enemies).toHaveLength(0);
    expect(world.shards).toHaveLength(1);
    expect(world.shards[0].value).toBe(shardDrop.value);
    expect(world.shards[0].entity.kind).toBe('pickup');
    expect(world.shards[0].entity.radius).toBe(shardDrop.radius);
    expect(world.shards[0].entity.active).toBe(true);
    expect(world.shards[0].entity.x).toBeGreaterThan(840);
    expect(world.shards[0].entity.x).toBeLessThan(910);
  });

  it('applies crit damage from the player stat block', () => {
    const world = makeWorld();
    const stats = new StatBlock({ ...playerStats, critChance: 1 });
    makePlayer(world, stats);
    const enemy = spawnAt(world, 900, 600, 1000);

    for (let i = 0; i < 20; i += 1) {
      world.step();
    }

    expect(enemy.entity.hp).toBeCloseTo(985, 6);
  });

  it('pierces through several enemies when the stat is raised', () => {
    const world = makeWorld();
    const stats = new StatBlock({ ...playerStats, pierce: 1 });
    makePlayer(world, stats);
    spawnAt(world, 900, 600);
    spawnAt(world, 1000, 600);

    for (let i = 0; i < 45; i += 1) {
      world.step();
    }

    expect(world.enemies).toHaveLength(0);
    expect(world.shards).toHaveLength(2);
    expect(world.projectiles).toHaveLength(0);
  });

  it('ignores pickups and the player during collision checks', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    player.weapons[0].cooldown = 10;
    const shard = spawnShard(world, 912, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    const projectile = spawnProjectile(world, {
      x: 900,
      y: 600,
      dirX: 1,
      dirY: 0,
      speed: 100,
      radius: 5,
      damage: 10,
      lifetime: 1,
      pierce: 0,
    });

    world.step();

    expect(shard.entity.active).toBe(true);
    expect(projectile?.entity.active).toBe(true);
    expect(world.projectiles).toHaveLength(1);
  });

  it('rejects invalid projectile tuning', () => {
    const world = makeWorld();
    makePlayer(world);
    const base = {
      x: 800,
      y: 600,
      dirX: 1,
      dirY: 0,
      speed: 500,
      radius: 5,
      damage: 10,
      lifetime: 1,
      pierce: 0,
    };

    expect(() => spawnProjectile(world, { ...base, dirX: 0, dirY: 0 })).toThrow(/direction/);
    expect(() => spawnProjectile(world, { ...base, speed: 0 })).toThrow(/speed/);
    expect(() => spawnProjectile(world, { ...base, lifetime: 0 })).toThrow(/lifetime/);
    expect(() => spawnProjectile(world, { ...base, damage: -1 })).toThrow(/damage/);
    expect(() => spawnProjectile(world, { ...base, pierce: 1.5 })).toThrow(/pierce/);
  });
});

describe('enemy damage', () => {
  it('returns zero for entities that are not enemies', () => {
    const world = makeWorld();
    makePlayer(world);
    const shard = spawnShard(world, 900, 600);

    if (shard === null) {
      throw new Error('expected a shard');
    }

    expect(damageEnemy(world, shard.entity, 10)).toBe(0);
    expect(shard.entity.active).toBe(true);
  });

  it('rejects negative damage', () => {
    const world = makeWorld();
    makePlayer(world);
    const enemy = spawnAt(world, 900, 600);

    expect(() => damageEnemy(world, enemy.entity, -1)).toThrow(/non-negative/);
  });
});

describe('combat determinism', () => {
  it('produces identical results for the same seed', () => {
    const run = (): string => {
      const world = makeWorld();
      makePlayer(world);
      spawnAt(world, 900, 600);
      spawnAt(world, 1100, 650);
      spawnAt(world, 600, 900);

      for (let i = 0; i < 120; i += 1) {
        world.step();
      }

      return JSON.stringify({
        enemies: world.enemies.map((enemy) => [enemy.entity.hp, enemy.entity.x.toFixed(9)]),
        shards: world.shards.map((shard) => [shard.entity.x.toFixed(9), shard.entity.y.toFixed(9)]),
        projectiles: world.projectiles.map((projectile) => [
          projectile.entity.x.toFixed(9),
          projectile.entity.y.toFixed(9),
        ]),
        rng: world.rng.getState(),
      });
    };

    expect(run()).toBe(run());
  });
});
