import { describe, expect, it } from 'vitest';
import { simConfig } from '../../src/data/sim';
import type { Entity, SpawnableKind } from '../../src/sim/world';
import { Team, World } from '../../src/sim/world';

function makeWorld(options: Partial<ConstructorParameters<typeof World>[0]> = {}): World {
  return new World({ seed: 1234, ...options });
}

function mustSpawn(
  world: World,
  kind: SpawnableKind,
  x: number,
  y: number,
  options?: Parameters<World['spawn']>[3],
): Entity {
  const entity = world.spawn(kind, x, y, options);

  if (entity === null) {
    throw new Error('expected a free entity slot');
  }

  return entity;
}

describe('World', () => {
  it('takes its timings from src/data/sim.ts', () => {
    const world = makeWorld();

    expect(world.fixedStep).toBe(simConfig.fixedStep);
    expect(world.maxSteps).toBe(simConfig.maxStepsPerFrame);
    expect(world.tick).toBe(0);
    expect(world.time).toBe(0);
    expect(world.accumulator).toBe(0);
    expect(world.capacity).toBe(simConfig.maxEntities);
    expect(world.arenaWidth).toBe(simConfig.arenaWidth);
    expect(world.arenaHeight).toBe(simConfig.arenaHeight);
  });

  it('rejects an invalid pool size', () => {
    expect(() => makeWorld({ maxEntities: 0 })).toThrow(/maxEntities/);
    expect(() => makeWorld({ maxEntities: 2.5 })).toThrow(/maxEntities/);
  });

  it('spawns bodies with unique ids, derived teams and defaults', () => {
    const world = makeWorld();

    const enemy = world.spawn('enemy', 100, 200);
    const player = world.spawn('player', 300, 400);
    const pickup = world.spawn('pickup', 500, 600);

    expect(enemy?.id).toBe(1);
    expect(player?.id).toBe(2);
    expect(pickup?.id).toBe(3);
    expect(enemy?.team).toBe(Team.Enemy);
    expect(player?.team).toBe(Team.Player);
    expect(pickup?.team).toBe(Team.Neutral);
    expect(world.activeCount).toBe(3);
    expect(enemy?.active).toBe(true);
    expect(enemy?.hp).toBe(1);
    expect(enemy?.maxHp).toBe(1);
    expect(enemy?.radius).toBe(simConfig.defaultEntityRadius);
  });

  it('applies spawn options', () => {
    const world = makeWorld();
    const body = world.spawn('enemy', 100, 200, {
      vx: 5,
      vy: -7,
      hp: 40,
      radius: 12,
      team: Team.Player,
    });

    expect(body?.vx).toBe(5);
    expect(body?.vy).toBe(-7);
    expect(body?.hp).toBe(40);
    expect(body?.maxHp).toBe(40);
    expect(body?.radius).toBe(12);
    expect(body?.team).toBe(Team.Player);
  });

  it('clamps spawn positions into the arena by body radius', () => {
    const world = makeWorld({ arenaWidth: 100, arenaHeight: 80 });

    expect(world.spawn('enemy', -50, -50, { radius: 5 })?.x).toBe(5);
    expect(world.spawn('enemy', 9999, 9999, { radius: 5 })?.y).toBe(75);
    expect(world.spawn('enemy', 50, 40, { radius: 500 })?.x).toBe(50);
  });

  it('returns null when the pool is exhausted and reuses freed slots', () => {
    const world = makeWorld({ maxEntities: 2 });

    const first = mustSpawn(world, 'enemy', 10, 10);
    expect(world.spawn('enemy', 20, 20)).not.toBeNull();
    expect(world.spawn('enemy', 30, 30)).toBeNull();
    expect(world.activeCount).toBe(2);

    expect(world.despawn(first)).toBe(true);
    expect(first.active).toBe(false);
    expect(world.despawn(first)).toBe(false);
    expect(world.activeCount).toBe(1);

    const reused = world.spawn('enemy', 40, 40);
    expect(reused).toBe(first);
    expect(reused?.id).toBe(3);
    expect(world.activeCount).toBe(2);
  });

  it('refuses to despawn a body from another world', () => {
    const left = makeWorld({ maxEntities: 1 });
    const right = makeWorld({ maxEntities: 1 });
    const foreign = mustSpawn(right, 'enemy', 10, 10);

    expect(() => left.despawn(foreign)).toThrow(/does not belong/);
  });

  it('runs exactly one fixed step per step() call', () => {
    const world = makeWorld();
    world.spawn('enemy', 10, 10);

    world.step();

    expect(world.tick).toBe(1);
    expect(world.time).toBeCloseTo(simConfig.fixedStep, 12);
  });

  it('moves bodies by velocity times the fixed step', () => {
    const world = makeWorld();
    const body = mustSpawn(world, 'enemy', 100, 100, { radius: 0, vx: 60, vy: -30 });

    world.step();

    expect(body.x).toBeCloseTo(101, 10);
    expect(body.y).toBeCloseTo(99.5, 10);

    for (let i = 0; i < 59; i += 1) {
      world.step();
    }

    expect(body.x).toBeCloseTo(160, 9);
    expect(body.y).toBeCloseTo(70, 9);
  });

  it('clamps moving bodies to the arena edges', () => {
    const world = makeWorld();
    const body = mustSpawn(world, 'enemy', 0, 0, { radius: 5, vx: -600, vy: -600 });

    expect(body.x).toBe(5);
    expect(body.y).toBe(5);

    world.step();

    expect(body.x).toBe(5);
    expect(body.y).toBe(5);
  });

  it('rebuilds the spatial grid from active bodies every step', () => {
    const world = makeWorld();
    const body = mustSpawn(world, 'enemy', 500, 500);

    expect(world.grid.count).toBe(0);

    world.step();
    expect(world.grid.count).toBe(1);
    expect(world.grid.queryCircle(500, 500, 10)).toEqual([body.id]);

    world.despawn(body);
    world.step();

    expect(world.grid.count).toBe(0);
    expect(world.grid.queryCircle(500, 500, 10)).toEqual([]);
  });

  it('converts a full second of frame time into 60 steps without drift', () => {
    const world = makeWorld();

    for (let i = 0; i < 60; i += 1) {
      expect(world.advance(1 / 60)).toBe(1);
    }

    expect(world.tick).toBe(60);
    expect(world.time).toBeCloseTo(1, 10);
    expect(world.accumulator).toBeLessThan(simConfig.fixedStep);
  });

  it('buffers partial frame time until a whole step is available', () => {
    const world = makeWorld();

    expect(world.advance(1 / 120)).toBe(0);
    expect(world.tick).toBe(0);
    expect(world.advance(1 / 120)).toBe(1);
    expect(world.tick).toBe(1);
  });

  it('caps catch-up steps per frame and drops the excess time', () => {
    const world = makeWorld();

    expect(world.advance(1)).toBe(simConfig.maxStepsPerFrame);
    expect(world.tick).toBe(simConfig.maxStepsPerFrame);
    // Only floating-point residue may stay buffered; a whole step must not.
    expect(world.accumulator).toBeLessThan(simConfig.fixedStep);

    expect(world.advance(1 / 60)).toBe(1);
  });

  it('ignores non-positive and non-finite frame times', () => {
    const world = makeWorld();

    expect(world.advance(0)).toBe(0);
    expect(world.advance(-1)).toBe(0);
    expect(world.advance(Number.NaN)).toBe(0);
    expect(world.advance(Number.POSITIVE_INFINITY)).toBe(0);
    expect(world.tick).toBe(0);
    expect(world.accumulator).toBe(0);
  });

  it('is fully deterministic for a given seed', () => {
    const build = (seed: number): string => {
      const world = makeWorld({ seed });

      for (let i = 0; i < 20; i += 1) {
        world.spawn('enemy', world.rng.range(100, 1500), world.rng.range(100, 1100), {
          vx: world.rng.range(-120, 120),
          vy: world.rng.range(-120, 120),
          radius: 8,
        });
      }

      for (let step = 0; step < 300; step += 1) {
        world.step();
      }

      const positions = world.entities
        .filter((entity) => entity.active)
        .map((entity) => [entity.id, entity.x.toFixed(12), entity.y.toFixed(12)]);

      return JSON.stringify({ tick: world.tick, positions, rngState: world.rng.getState() });
    };

    expect(build(777)).toBe(build(777));
    expect(build(777)).not.toBe(build(778));
  });
});
