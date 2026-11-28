import { describe, expect, it } from 'vitest';
import type { HazardSpec } from '../../src/data/hazards';
import { hazardConfig } from '../../src/data/hazards';
import { simConfig } from '../../src/data/sim';
import { spawnHazard, updateHazards } from '../../src/sim/hazard';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

const poisonPool: HazardSpec = {
  radius: 100,
  duration: 3,
  tickInterval: 1,
  damage: 5,
  color: 'poison',
};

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

function stepSeconds(world: World, seconds: number): void {
  const steps = Math.round(seconds / DT);

  for (let i = 0; i < steps; i += 1) {
    world.step();
  }
}

describe('hazard pools', () => {
  it('stores the data of the spec and waits one interval before the first tick', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    const hazard = spawnHazard(world, player.entity.x, player.entity.y, poisonPool);

    expect(hazard.radius).toBe(poisonPool.radius);
    expect(hazard.damage).toBe(poisonPool.damage);
    expect(hazard.color).toBe('poison');
    expect(world.hazards).toContain(hazard);

    stepSeconds(world, 0.9);

    expect(player.entity.hp).toBe(100);

    stepSeconds(world, 0.2);

    expect(player.entity.hp).toBe(95);
  });

  it('keeps ticking while the player stays inside', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnHazard(world, player.entity.x, player.entity.y, poisonPool);
    stepSeconds(world, 2.1);

    expect(player.entity.hp).toBe(90);
  });

  it('does not damage a player outside the radius', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnHazard(world, player.entity.x + 400, player.entity.y, poisonPool);
    stepSeconds(world, 2.1);

    expect(player.entity.hp).toBe(100);
  });

  it('expires after its duration', () => {
    const world = makeWorld();
    makePlayer(world);
    spawnHazard(world, 300, 300, poisonPool);

    stepSeconds(world, 2.9);

    expect(world.hazards).toHaveLength(1);

    stepSeconds(world, 0.2);

    expect(world.hazards).toHaveLength(0);
  });

  it('drops the oldest pool when the active cap is reached', () => {
    const world = makeWorld();
    makePlayer(world);

    for (let index = 0; index < hazardConfig.maxActive + 1; index += 1) {
      spawnHazard(world, 100 + index, 200, poisonPool);
    }

    expect(world.hazards).toHaveLength(hazardConfig.maxActive);
    expect(world.hazards[0]?.x).toBe(101);
  });

  it('does not throw or damage a dead player', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    spawnHazard(world, player.entity.x, player.entity.y, poisonPool);
    damagePlayer(player, 1000);

    expect(() => stepSeconds(world, 2)).not.toThrow();
    expect(player.alive).toBe(false);
    expect(player.entity.hp).toBe(0);
  });

  it('handles a world without a player', () => {
    const world = makeWorld();

    spawnHazard(world, 300, 300, poisonPool);

    expect(() => updateHazards(world)).not.toThrow();
    expect(world.hazards).toHaveLength(1);
  });
});
