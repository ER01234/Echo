import { describe, expect, it } from 'vitest';
import { defaultCharacterId } from '../../src/data/characters';
import { echoCombatConfig } from '../../src/data/echo';
import type { EchoSnapshot } from '../../src/data/echo';
import { playerStats } from '../../src/data/player';
import { combatTags } from '../../src/data/tags';
import type { ContentTag } from '../../src/data/tags';
import type { WeaponId } from '../../src/data/weapons';
import { echoPower, spawnEcho, updateEcho } from '../../src/sim/echo';
import type { EchoState } from '../../src/sim/echo';
import { spawnEnemy } from '../../src/sim/enemy';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import type { PlayerState } from '../../src/sim/player';
import { emptyTagCounts } from '../../src/sim/tags';
import type { TagCounts } from '../../src/sim/tags';
import { World } from '../../src/sim/world';

function tags(partial: Partial<Record<ContentTag, number>> = {}): TagCounts {
  const result = emptyTagCounts();

  for (const tag of combatTags) {
    const value = partial[tag];

    if (value !== undefined) {
      result[tag] = value;
    }
  }

  return result;
}

function snapshot(overrides: Partial<EchoSnapshot> = {}): EchoSnapshot {
  return {
    character: defaultCharacterId,
    weapons: ['sparkWand'],
    upgrades: [],
    tags: tags({ lightning: 1 }),
    depthReached: 3,
    createdAt: 1000,
    name: 'ГРОЗОВОЕ ЭХО IV',
    ...overrides,
  };
}

function makeWorld(seed = 7): World {
  return new World({ seed });
}

function makePlayer(world: World): PlayerState {
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a spawnable player');
  }

  return player;
}

function spawnEchoOrThrow(world: World, echoSnapshot: EchoSnapshot): EchoState {
  const echo = spawnEcho(world, echoSnapshot);

  if (echo === null) {
    throw new Error('expected a spawnable Echo');
  }

  return echo;
}

function spawnEnemyAt(world: World, x: number, y: number, hp = 1_000) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected a spawnable enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

describe('echoPower', () => {
  it('grows 0.1 per depth from 0.4', () => {
    expect(echoPower(0)).toBeCloseTo(0.4, 10);
    expect(echoPower(3)).toBeCloseTo(0.7, 10);
    expect(echoPower(5)).toBeCloseTo(0.9, 10);
    expect(echoPower(9)).toBeCloseTo(1.2, 10);
  });

  it('clamps at the documented maximum', () => {
    expect(echoPower(20)).toBeCloseTo(echoCombatConfig.maxPower, 10);
    expect(echoPower(99)).toBeCloseTo(1.2, 10);
  });

  it('treats hostile depths as the base power', () => {
    expect(echoPower(-4)).toBeCloseTo(echoCombatConfig.powerBase, 10);
    expect(echoPower(Number.NaN)).toBeCloseTo(echoCombatConfig.powerBase, 10);
    expect(echoPower(2.9)).toBeCloseTo(0.6, 10);
  });
});

describe('spawning the Echo', () => {
  it('attaches the ghost to the world behind the player', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot());

    expect(world.echo).toBe(echo);
    expect(echo.entity.kind).toBe('echo');
    expect(echo.entity.active).toBe(true);
    expect(echo.entity.x).toBeCloseTo(player.entity.x - echoCombatConfig.followDistance, 0);
    expect(echo.entity.y).toBeCloseTo(player.entity.y, 0);
  });

  it('copies known snapshot weapons and drops unknown ones', () => {
    const world = makeWorld();
    makePlayer(world);
    const weapons = ['sparkWand', 'orbitBlades', 'nope'] as unknown as WeaponId[];
    const echo = spawnEchoOrThrow(world, snapshot({ weapons }));

    expect(echo.weapons.map((weapon) => weapon.id)).toEqual(['sparkWand', 'orbitBlades']);
  });

  it('rebuilds stats from the snapshot upgrades', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ upgrades: ['honedEdge', 'nope'] }));

    expect(echo.stats.get('damage')).toBeCloseTo(playerStats.damage * 1.1, 10);
  });

  it('rebuilds the base block from the snapshot character', () => {
    const wardenWorld = makeWorld();
    makePlayer(wardenWorld);
    const warden = spawnEchoOrThrow(wardenWorld, snapshot({ character: 'warden' }));

    expect(warden.stats.get('maxHp')).toBe(130);

    const pyromancerWorld = makeWorld();
    makePlayer(pyromancerWorld);
    const pyromancer = spawnEchoOrThrow(pyromancerWorld, snapshot({ character: 'pyromancer' }));

    expect(pyromancer.stats.get('maxHp')).toBe(85);
    expect(pyromancer.stats.get('damage')).toBe(12);
  });

  it('takes its power from the snapshot depth', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ depthReached: 5 }));

    expect(echo.power).toBeCloseTo(0.9, 10);
  });
});

describe('following the player', () => {
  it('catches up to the follow point and stops there', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: [] }));

    echo.entity.x = 100;
    echo.entity.y = 100;

    for (let step = 0; step < 200; step += 1) {
      world.step();
    }

    const targetX = player.entity.x - echoCombatConfig.followDistance;
    const distance = Math.hypot(echo.entity.x - targetX, echo.entity.y - player.entity.y);

    expect(distance).toBeLessThanOrEqual(echoCombatConfig.arriveDistance + 1);
    expect(Math.hypot(echo.entity.vx, echo.entity.vy)).toBe(0);
  });

  it('freezes when the player is gone', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: [] }));

    damagePlayer(player, 10_000);
    const beforeX = echo.entity.x;
    const beforeY = echo.entity.y;

    for (let step = 0; step < 30; step += 1) {
      world.step();
    }

    expect(echo.entity.x).toBeCloseTo(beforeX, 10);
    expect(echo.entity.y).toBeCloseTo(beforeY, 10);
    expect(echo.entity.vx).toBe(0);
    expect(echo.entity.vy).toBe(0);
  });
});

describe('attacking with snapshot weapons', () => {
  it('fires a projectile at the nearest enemy with the weapon tag', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['sparkWand'] }));
    spawnEnemyAt(world, echo.entity.x + 200, echo.entity.y);

    world.step();

    expect(world.projectiles).toHaveLength(1);
    expect(world.projectiles[0].tags).toEqual(['lightning']);
    expect(world.projectiles[0].damage).toBeGreaterThan(0);
  });

  it('scales damage with the snapshot power', () => {
    function shotDamage(depth: number): number {
      const world = makeWorld();
      makePlayer(world);
      const echo = spawnEchoOrThrow(
        world,
        snapshot({ weapons: ['sparkWand'], depthReached: depth }),
      );
      spawnEnemyAt(world, echo.entity.x + 200, echo.entity.y);

      world.step();

      return world.projectiles[0]?.damage ?? 0;
    }

    const base = shotDamage(0);
    const deep = shotDamage(5);

    expect(base).toBeGreaterThan(0);
    expect(deep / base).toBeCloseTo(echoPower(5) / echoPower(0), 10);
  });

  it('does not fire without a target in range', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['sparkWand'] }));
    spawnEnemyAt(world, echo.entity.x + 900, echo.entity.y);

    world.step();

    expect(world.projectiles).toHaveLength(0);
  });

  it('honours its own weapon cooldown', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['sparkWand'] }));
    spawnEnemyAt(world, echo.entity.x + 200, echo.entity.y);

    world.step();
    world.step();

    expect(world.projectiles).toHaveLength(1);
  });

  it('sweeps orbit blades for damage without spawning projectiles', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['orbitBlades'] }));
    const enemy = spawnEnemyAt(world, echo.entity.x + 70, echo.entity.y);

    world.step();

    expect(world.projectiles).toHaveLength(0);
    expect(enemy.entity.hp).toBeLessThan(1_000);
  });

  it('turns the summon weapon into a spectral shot', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['spiritSummon'] }));
    spawnEnemyAt(world, echo.entity.x + 200, echo.entity.y);

    world.step();

    expect(world.projectiles).toHaveLength(1);
    expect(world.projectiles[0].tags).toEqual(['summon']);
  });
});

describe('safety and lifecycle', () => {
  it('cannot be hurt by enemies', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: [] }));
    spawnEnemyAt(world, echo.entity.x, echo.entity.y, 10_000);

    for (let step = 0; step < 120; step += 1) {
      world.step();
    }

    expect(echo.entity.active).toBe(true);
    expect(echo.entity.hp).toBe(1);
  });

  it('clears the world reference when its body is despawned', () => {
    const world = makeWorld();
    makePlayer(world);
    const echo = spawnEchoOrThrow(world, snapshot({ weapons: [] }));

    world.despawn(echo.entity);
    world.step();

    expect(world.echo).toBeNull();
  });

  it('does nothing when the world has no Echo', () => {
    const world = makeWorld();
    makePlayer(world);

    expect(() => updateEcho(world)).not.toThrow();
    expect(world.echo).toBeNull();
  });

  it('produces identical runs for the same seed', () => {
    function run(): { x: number; y: number; damage: number } {
      const world = makeWorld(11);
      makePlayer(world);
      const echo = spawnEchoOrThrow(world, snapshot({ weapons: ['sparkWand'] }));
      spawnEnemyAt(world, echo.entity.x + 220, echo.entity.y);

      world.step();
      const damage = world.projectiles[0]?.damage ?? 0;

      for (let step = 1; step < 60; step += 1) {
        world.step();
      }

      return {
        x: echo.entity.x,
        y: echo.entity.y,
        damage,
      };
    }

    expect(run()).toEqual(run());
  });
});
