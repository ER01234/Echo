import { describe, expect, it } from 'vitest';
import { biomeDefinitions } from '../../src/data/biomes';
import { playerStats } from '../../src/data/player';
import { roomConfig } from '../../src/data/room';
import { simConfig } from '../../src/data/sim';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { spawnEnemyRing } from '../../src/sim/enemy';
import { createRoom, generateWave, waveCount } from '../../src/sim/room';
import { runStructure } from '../../src/sim/run';
import { World } from '../../src/sim/world';

const DT = simConfig.fixedStep;

function makeWorld(seed = 42): World {
  return new World({ seed });
}

function stepSeconds(world: World, seconds: number): void {
  const steps = Math.round(seconds / DT);

  for (let i = 0; i < steps; i += 1) {
    world.step();
  }
}

describe('generateWave', () => {
  it('builds the configured number of waves on the arena ring', () => {
    const plan = generateWave(0, 42);
    const kinds = plan.spawns.flatMap((wave) => wave.groups.map((group) => group.kind));

    expect(plan.durationSeconds).toBe(roomConfig.durationSeconds);
    expect(plan.maxAlive).toBe(roomConfig.maxAlive);
    expect(plan.spawns).toHaveLength(8);
    expect(kinds).toEqual(
      expect.arrayContaining(['crawler', 'rat', 'archer', 'shieldbearer', 'bomber', 'ghost']),
    );
    expect(kinds).toContain('ruinWarden');
    expect(
      plan.spawns.every((wave) =>
        wave.groups.every((group) => Number.isInteger(group.count) && group.count > 0),
      ),
    ).toBe(true);
  });

  it('puts exactly one elite in the configured wave', () => {
    const plan = generateWave(0, 42);
    const eliteWaves = plan.spawns
      .map((wave, index) => ({ wave, index }))
      .filter(({ wave }) => wave.groups.some((group) => group.kind === 'ruinWarden'));

    expect(eliteWaves).toHaveLength(1);
    expect(eliteWaves[0]?.index).toBe(roomConfig.eliteWaveIndex);
    expect(eliteWaves[0]?.wave.groups.find((group) => group.kind === 'ruinWarden')?.count).toBe(1);
  });

  it('schedules waves in ascending order inside the room duration', () => {
    const plan = generateWave(0, 42);
    let previous = -1;

    for (const wave of plan.spawns) {
      expect(wave.at).toBeGreaterThan(previous);
      expect(wave.at).toBeGreaterThanOrEqual(0);
      expect(wave.at).toBeLessThan(plan.durationSeconds);
      previous = wave.at;
    }
  });

  it('grows wave sizes', () => {
    const plan = generateWave(0, 42);

    for (let i = 1; i < plan.spawns.length; i += 1) {
      expect(waveCount(plan.spawns[i])).toBeGreaterThan(waveCount(plan.spawns[i - 1]));
    }
  });

  it('is reproducible for the same seed and room', () => {
    expect(generateWave(0, 42)).toEqual(generateWave(0, 42));
  });

  it('changes with the seed and room index', () => {
    expect(generateWave(0, 42)).not.toEqual(generateWave(0, 43));
    expect(generateWave(0, 42)).not.toEqual(generateWave(1, 42));
  });

  it('rejects an invalid room index', () => {
    expect(() => generateWave(-1, 42)).toThrow(/room index/i);
    expect(() => generateWave(1.5, 42)).toThrow(/room index/i);
  });
});

describe('biome rooms', () => {
  it('builds a wave room from the requested biome', () => {
    const world = makeWorld();
    const room = createRoom(world, 0, 'mires');
    const kinds = new Set(
      room.plan.spawns.flatMap((wave) => wave.groups.map((group) => group.kind)),
    );

    expect(room.biomeId).toBe('mires');

    const allowed = [...biomeDefinitions.mires.enemyIds, ...biomeDefinitions.mires.eliteIds];

    for (const kind of kinds) {
      expect(allowed).toContain(kind);
    }

    expect(kinds.has('mireSlug')).toBe(true);
    expect(kinds.has('bogElder')).toBe(true);
  });

  it('keeps the ruins as the default biome', () => {
    const world = makeWorld();
    const room = createRoom(world, 0);

    expect(room.biomeId).toBe('ruins');
    expect(room.kind).toBe('wave');
  });

  it('spawns the boss that belongs to the biome', () => {
    const world = makeWorld();
    const room = createRoom(world, roomConfig.bossRoomIndex, 'mires');

    expect(room.kind).toBe('boss');
    expect(room.biomeId).toBe('mires');
    expect(room.bossId).toBe('mireMother');
    expect(world.boss?.enemy.kind).toBe('mireMother');
  });

  it('derives the biome and the boss from the global room index', () => {
    const ruinsWorld = makeWorld();
    const ruinsRoom = createRoom(ruinsWorld, runStructure.bossRoomIndex);

    expect(ruinsRoom.biomeId).toBe('ruins');
    expect(ruinsRoom.bossId).toBe('stoneGuardian');

    const miresWorld = makeWorld();
    const miresRoom = createRoom(
      miresWorld,
      runStructure.roomsPerBiome + runStructure.bossRoomIndex,
    );

    expect(miresRoom.kind).toBe('boss');
    expect(miresRoom.biomeId).toBe('mires');
    expect(miresRoom.bossId).toBe('mireMother');
    expect(miresWorld.boss?.enemy.kind).toBe('mireMother');

    const spireWorld = makeWorld();
    const spireRoom = createRoom(spireWorld, runStructure.totalRooms - 1);

    expect(spireRoom.kind).toBe('boss');
    expect(spireRoom.biomeId).toBe('spire');
    expect(spireRoom.bossId).toBe('antichronicler');
    expect(spireWorld.boss?.enemy.kind).toBe('antichronicler');
  });

  it('starts the mires wave rooms after the ruins boss', () => {
    const world = makeWorld();
    const room = createRoom(world, runStructure.roomsPerBiome);

    expect(room.kind).toBe('wave');
    expect(room.biomeId).toBe('mires');
  });

  it('starts the spire wave rooms after the mires boss', () => {
    const world = makeWorld();
    const room = createRoom(world, runStructure.roomsPerBiome * 2);

    expect(room.kind).toBe('wave');
    expect(room.biomeId).toBe('spire');
  });

  it('rejects an unknown biome instead of falling back silently', () => {
    const world = makeWorld();

    expect(() => createRoom(world, 0, 'void' as 'mires')).toThrow(/unknown biome/i);
  });

  it('derives the same plan for the same biome seed and room', () => {
    expect(generateWave(1, 77, 'mires')).toEqual(generateWave(1, 77, 'mires'));
    expect(generateWave(1, 77, 'mires')).not.toEqual(generateWave(1, 77, 'ruins'));
  });
});

describe('room lifecycle', () => {
  it('attaches a fresh active room to the world', () => {
    const world = makeWorld();

    expect(world.room).toBeNull();

    const room = createRoom(world, 0);

    expect(world.room).toBe(room);
    expect(room.status).toBe('active');
    expect(room.elapsed).toBe(0);
    expect(room.nextSpawn).toBe(0);
    expect(world.roomTimeLeft).toBe(roomConfig.durationSeconds);
  });

  it('allows only one room per world', () => {
    const world = makeWorld();
    createRoom(world);

    expect(() => createRoom(world)).toThrow(/already has a room/);
  });

  it('does not spawn before the first wave', () => {
    const world = makeWorld();
    createRoom(world);

    stepSeconds(world, 0.2);

    expect(world.enemies).toHaveLength(0);
  });

  it('spawns the first wave after its delay', () => {
    const world = makeWorld();
    const room = createRoom(world);

    stepSeconds(world, 1);

    expect(world.enemies).toHaveLength(waveCount(room.plan.spawns[0]));
  });

  it('spawns every wave over the room duration', () => {
    const world = makeWorld();
    const room = createRoom(world);
    const expected = room.plan.spawns.reduce((total, wave) => total + waveCount(wave), 0);

    stepSeconds(world, roomConfig.durationSeconds);

    expect(world.enemies).toHaveLength(expected);
    expect(room.nextSpawn).toBe(room.plan.spawns.length);
  });

  it('wins when the timer runs out', () => {
    const world = makeWorld();
    const room = createRoom(world);

    stepSeconds(world, roomConfig.durationSeconds - 1);
    expect(room.status).toBe('active');

    stepSeconds(world, 1);

    expect(room.status).toBe('won');
    expect(world.roomTimeLeft).toBe(0);
  });

  it('loses when the player dies, and stops the clock', () => {
    const world = makeWorld();
    const player = createPlayer(world);

    if (player === null) {
      throw new Error('expected a player');
    }

    const room = createRoom(world);
    damagePlayer(player, playerStats.maxHp);
    world.step();

    expect(room.status).toBe('lost');

    const elapsed = room.elapsed;
    world.step();

    expect(room.elapsed).toBe(elapsed);
  });

  it('does not exceed maxAlive enemies on the field', () => {
    const world = makeWorld();
    const room = createRoom(world);
    spawnEnemyRing(world, 'crawler', room.plan.maxAlive);

    expect(world.enemies).toHaveLength(room.plan.maxAlive);

    stepSeconds(world, 1);

    expect(world.enemies).toHaveLength(room.plan.maxAlive);
    expect(room.nextSpawn).toBeGreaterThanOrEqual(1);
  });

  it('keeps the timer of a room that starts later', () => {
    const world = makeWorld();
    stepSeconds(world, 2);
    createRoom(world);

    expect(world.roomTimeLeft).toBe(roomConfig.durationSeconds);

    stepSeconds(world, 1);

    expect(world.roomTimeLeft).toBeCloseTo(roomConfig.durationSeconds - 1, 9);
  });

  it('is deterministic for the same seed', () => {
    const run = (seed: number): string => {
      const world = makeWorld(seed);
      createRoom(world);
      stepSeconds(world, 12);

      return JSON.stringify({
        enemies: world.enemies.map((enemy) => [
          enemy.entity.x.toFixed(9),
          enemy.entity.y.toFixed(9),
        ]),
        rng: world.rng.getState(),
      });
    };

    expect(run(9)).toBe(run(9));
    expect(run(9)).not.toBe(run(10));
  });
});
