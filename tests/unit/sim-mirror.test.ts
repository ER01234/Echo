import { describe, expect, it } from 'vitest';
import { mirrorConfig } from '../../src/data/mirror';
import { simConfig } from '../../src/data/sim';
import { weaponDefinitions } from '../../src/data/weapons';
import type { WeaponId } from '../../src/data/weapons';
import { createPlayer } from '../../src/sim/player';
import { spawnMirror } from '../../src/sim/mirror';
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

function spawnTestMirror(
  world: World,
  x: number,
  y: number,
  weapons: readonly WeaponId[] = ['sparkWand'],
) {
  const mirror = spawnMirror(world, {
    weapons,
    name: 'ПЛАМЕННОЕ ЭХО III',
    power: 1,
    lifetime: 5,
    x,
    y,
  });

  if (mirror === null) {
    throw new Error('expected a mirror');
  }

  return mirror;
}

describe('mirror copy', () => {
  it('copies the name, weapons and power into a hostile ghost', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const mirror = spawnTestMirror(world, player.entity.x + 300, player.entity.y);

    expect(world.mirror).toBe(mirror);
    expect(mirror.entity.kind).toBe('echo');
    expect(mirror.name).toBe('ПЛАМЕННОЕ ЭХО III');
    expect(mirror.weapons.map((weapon) => weapon.id)).toEqual(['sparkWand']);
    expect(mirror.power).toBe(1);
    expect(mirror.lifetime).toBe(5);
    expect(mirror.remaining).toBe(5);
  });

  it('clamps hostile power and lifetime instead of accepting garbage', () => {
    const world = makeWorld();
    const mirror = spawnMirror(world, {
      weapons: [],
      name: 'ЗЕРКАЛО',
      power: Number.NaN,
      lifetime: -4,
      x: 300,
      y: 300,
    });

    expect(mirror?.power).toBe(0);
    expect(mirror?.lifetime).toBeGreaterThan(0);
  });

  it('fires copied projectiles in the weapon colour at the player', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnTestMirror(world, player.entity.x + 300, player.entity.y);
    world.step();

    expect(world.enemyProjectiles.length).toBeGreaterThan(0);
    expect(world.enemyProjectiles[0]?.color).toBe(weaponDefinitions.sparkWand.color);

    advanceUntil(world, () => player.entity.hp < player.entity.maxHp);

    expect(player.entity.hp).toBeLessThan(player.entity.maxHp);
  });

  it('keeps its distance instead of hugging the player', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const mirror = spawnTestMirror(world, player.entity.x + 60, player.entity.y);
    const startX = mirror.entity.x;

    stepSeconds(world, 0.5);

    expect(mirror.entity.x).toBeGreaterThan(startX);
    expect(Math.abs(mirror.entity.x - player.entity.x)).toBeGreaterThan(60);
  });

  it('hits with copied orbit blades when the player stands in the ring', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const mirror = spawnTestMirror(world, player.entity.x + 300, player.entity.y, ['orbitBlades']);

    player.entity.x = mirror.entity.x + mirrorConfig.orbitRadius;
    player.entity.y = mirror.entity.y;
    world.step();

    expect(player.entity.hp).toBeLessThan(player.entity.maxHp);
  });

  it('expires after its lifetime and leaves the world', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const mirror = spawnMirror(world, {
      weapons: ['sparkWand'],
      name: 'ЗЕРКАЛО',
      power: 1,
      lifetime: 0.3,
      x: player.entity.x + 200,
      y: player.entity.y,
    });

    if (mirror === null) {
      throw new Error('expected a mirror');
    }

    world.step();

    expect(world.mirror).toBe(mirror);

    stepSeconds(world, 0.4);

    expect(world.mirror).toBeNull();
    expect(mirror.entity.active).toBe(false);
  });

  it('replaces an existing mirror instead of stacking copies', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const first = spawnTestMirror(world, player.entity.x + 200, player.entity.y);
    const firstId = first.entity.id;
    const second = spawnTestMirror(world, player.entity.x - 200, player.entity.y);
    const activeEchoes = world.entities.filter(
      (entity) => entity.active && entity.kind === 'echo',
    ).length;

    expect(world.mirror).toBe(second);
    expect(second.entity.id).not.toBe(firstId);
    expect(activeEchoes).toBe(1);
  });

  it('stops firing without a living player but still expires', () => {
    const world = makeWorld();
    makePlayer(world);
    const mirror = spawnMirror(world, {
      weapons: ['sparkWand'],
      name: 'ЗЕРКАЛО',
      power: 1,
      lifetime: 0.4,
      x: 300,
      y: 300,
    });

    if (mirror === null) {
      throw new Error('expected a mirror');
    }

    stepSeconds(world, 0.1);

    const projectiles = world.enemyProjectiles.length;

    // Kill the player: the mirror becomes inert and cannot shoot.
    world.player!.alive = false;
    stepSeconds(world, 0.1);

    expect(world.enemyProjectiles.length).toBe(projectiles);

    stepSeconds(world, 0.3);

    expect(world.mirror).toBeNull();
  });
});
