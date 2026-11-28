import { describe, expect, it } from 'vitest';
import { playerStats } from '../../src/data/player';
import { spawnEnemy } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { StatBlock } from '../../src/sim/stat-block';
import { World } from '../../src/sim/world';

function makeWorld(seed = 42): World {
  return new World({ seed });
}

function makePlayer(
  world: World,
  weapons: readonly string[] = [],
  upgrades: readonly string[] = [],
) {
  const player = createPlayer(world, {
    weapons: weapons as never,
    upgrades,
  });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

function spawnAt(world: World, x: number, y: number, hp = 100) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected an enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

describe('chain lightning', () => {
  it('jumps between nearby enemies with falling damage', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['chainLightning']);
    const first = spawnAt(world, player.entity.x + 100, player.entity.y);
    const second = spawnAt(world, player.entity.x + 260, player.entity.y);
    const third = spawnAt(world, player.entity.x + 420, player.entity.y);

    world.step();

    expect(first.entity.hp).toBeLessThan(100);
    expect(second.entity.hp).toBeLessThan(100);
    expect(third.entity.hp).toBeLessThan(100);
    expect(world.effects.length).toBeGreaterThanOrEqual(3);
    expect(first.entity.hp).toBeLessThan(second.entity.hp);
    expect(second.entity.hp).toBeLessThan(third.entity.hp);
  });

  it('does nothing without a target', () => {
    const world = makeWorld();
    makePlayer(world, ['chainLightning']);

    world.step();

    expect(world.effects).toHaveLength(0);
  });
});

describe('fire trail', () => {
  it('drops burning puddles while the player moves', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['fireTrail']);
    const startX = player.entity.x;
    const nearby = spawnAt(world, startX + 10, player.entity.y);

    for (let step = 0; step < 40; step += 1) {
      world.step({ moveX: 1, moveY: 0, dash: false });
    }

    expect(world.puddles.length).toBeGreaterThan(0);
    expect(nearby.statuses.some((status) => status.id === 'burning')).toBe(true);
  });
});

describe('poison cloud', () => {
  it('poisons enemies inside the aura', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['poisonCloud']);
    const inside = spawnAt(world, player.entity.x + 60, player.entity.y);
    const outside = spawnAt(world, player.entity.x + 300, player.entity.y);

    world.step();

    expect(inside.statuses.some((status) => status.id === 'poison')).toBe(true);
    expect(outside.statuses.some((status) => status.id === 'poison')).toBe(false);
  });
});

describe('projectile count', () => {
  function multishotPlayer(world: World, extra: number) {
    const stats = new StatBlock(playerStats);

    stats.addModifiers([{ stat: 'projectileCount', kind: 'flat', value: extra, source: 'test' }]);

    const player = createPlayer(world, { stats, weapons: ['sparkWand'] });

    if (player === null) {
      throw new Error('expected a player');
    }

    return player;
  }

  it('fans extra projectiles out of one shot', () => {
    const world = makeWorld();
    const player = multishotPlayer(world, 2);

    spawnAt(world, player.entity.x + 300, player.entity.y);
    world.step();

    expect(world.projectiles).toHaveLength(3);
    const angles = world.projectiles.map((projectile) =>
      Math.atan2(projectile.entity.vy, projectile.entity.vx),
    );

    expect(new Set(angles.map((angle) => angle.toFixed(4))).size).toBe(3);
  });

  it('keeps a single projectile without the stat', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand']);

    spawnAt(world, player.entity.x + 300, player.entity.y);
    world.step();

    expect(world.projectiles).toHaveLength(1);
  });
});

describe('echo strike mutation', () => {
  it('repeats every fifth projectile attack in the echo colour', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand'], ['echoStrike']);

    spawnAt(world, player.entity.x + 300, player.entity.y);
    player.attackCount = 4;
    world.step();

    expect(player.attackCount).toBe(5);
    expect(world.projectiles).toHaveLength(2);
    expect(world.projectiles.map((projectile) => projectile.color).sort()).toEqual([
      'echo',
      'shock',
    ]);
  });

  it('does not repeat ordinary shots', () => {
    const world = makeWorld();
    makePlayer(world, ['sparkWand'], ['echoStrike']);

    spawnAt(world, 1100, 600);
    world.step();

    expect(world.projectiles).toHaveLength(1);
  });
});
