import { describe, expect, it } from 'vitest';
import { botConfig } from '../../src/data/bot';
import { playerStats } from '../../src/data/player';
import { spawnEnemy } from '../../src/sim/enemy';
import { spawnHazard } from '../../src/sim/hazard';
import { spawnShard } from '../../src/sim/pickup';
import { createPlayer, damagePlayer } from '../../src/sim/player';
import { World } from '../../src/sim/world';
import { botInput } from '../../tools/bot';
import type { RunResult } from '../../tools/simulate';
import { simulateRun, summarize } from '../../tools/simulate';

function makeWorld(): World {
  return new World({ seed: 3 });
}

function makePlayer(world: World, x?: number, y?: number) {
  const player = createPlayer(world, x === undefined || y === undefined ? {} : { x, y });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

function enemyAt(world: World, x: number, y: number) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected an enemy');
  }

  return enemy;
}

describe('botInput', () => {
  it('stays still at the arena centre', () => {
    const world = makeWorld();
    makePlayer(world);

    expect(botInput(world)).toEqual({ moveX: 0, moveY: 0, dash: false });
  });

  it('walks back to the centre from the edge', () => {
    const world = makeWorld();
    makePlayer(world, 300, 300);

    const input = botInput(world);

    expect(input.moveX).toBeGreaterThan(0);
    expect(input.moveY).toBeGreaterThan(0);
    expect(input.dash).toBe(false);
  });

  it('flees from a nearby enemy and dashes when it is very close', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    enemyAt(world, player.entity.x + 60, player.entity.y);

    const input = botInput(world);

    expect(input.moveX).toBeLessThan(0);
    expect(input.moveY).toBeCloseTo(0, 12);
    expect(input.dash).toBe(true);
  });

  it('does not dash while the dash is cooling down', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    player.dashCooldownFor = 1;
    enemyAt(world, player.entity.x + 60, player.entity.y);

    expect(botInput(world).dash).toBe(false);
  });

  it('does not dash at enemies outside the dash radius', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    enemyAt(world, player.entity.x + botConfig.dashRadius + 10, player.entity.y);

    const input = botInput(world);

    expect(input.moveX).toBeLessThan(0);
    expect(input.dash).toBe(false);
  });

  it('walks to a nearby shard when there is no threat', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    spawnShard(world, player.entity.x + 100, player.entity.y);

    const input = botInput(world);

    expect(input.moveX).toBeGreaterThan(0);
    expect(input.moveY).toBe(0);
  });

  it('ignores shards outside the seek radius and returns to the centre', () => {
    const world = makeWorld();
    makePlayer(world, 600, 600);
    spawnShard(world, 600, 1100);

    const input = botInput(world);

    expect(input.moveX).toBeGreaterThan(0);
    expect(input.moveY).toBe(0);
  });

  it('does nothing when the player is dead', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    damagePlayer(player, playerStats.maxHp);

    expect(botInput(world)).toEqual({ moveX: 0, moveY: 0, dash: false });
  });
});

describe('botInput danger handling', () => {
  it('casts the signature ability at a close enemy', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    enemyAt(world, player.entity.x + 60, player.entity.y);

    expect(botInput(world).ability).toBe(true);
  });

  it('does not cast the ability while it is cooling down', () => {
    const world = makeWorld();
    const player = makePlayer(world);
    player.abilityCooldownFor = 2;
    enemyAt(world, player.entity.x + 60, player.entity.y);

    expect(botInput(world).ability).toBe(false);
  });

  it('steps out of a damaging hazard', () => {
    const world = makeWorld();
    makePlayer(world, 800, 600);
    spawnHazard(world, 760, 600, {
      radius: 80,
      damage: 4,
      tickInterval: 1,
      color: 'poison',
      duration: 3,
    });

    const input = botInput(world);

    expect(input.moveX).toBeGreaterThan(0);
    expect(Math.abs(input.moveY)).toBeLessThan(1e-6);
  });

  it('steps out of an elite slam wind-up outside the flee radius', () => {
    const world = makeWorld();
    makePlayer(world, 800, 600);
    const elite = spawnEnemy(world, 'bogElder', 970, 600);

    if (elite === null) {
      throw new Error('expected an elite');
    }

    elite.phase = 'windup';
    elite.phaseFor = 0.4;
    elite.windupTotal = 0.8;

    const input = botInput(world);

    expect(input.moveX).toBeLessThan(0);
    expect(Math.abs(input.moveY)).toBeLessThan(1e-6);
  });
});

describe('simulateRun', () => {
  it('is deterministic for the same seed', () => {
    expect(simulateRun(5)).toEqual(simulateRun(5));
  });

  it('returns a complete result inside the room time budget', () => {
    const result = simulateRun(5);

    expect(result.seed).toBe(5);
    expect(['won', 'lost', 'timeout']).toContain(result.status);
    expect(result.elapsedSeconds).toBeGreaterThan(0);
    expect(result.elapsedSeconds).toBeLessThanOrEqual(45 + botConfig.maxOvertimeSeconds);
    expect(result.hp).toBeGreaterThanOrEqual(0);
    expect(result.shards).toBeGreaterThanOrEqual(0);
    expect(result.kills).toBeGreaterThanOrEqual(result.shards);
    expect(result.enemiesLeft).toBeGreaterThanOrEqual(0);
  });

  it('rejects a non-finite seed', () => {
    expect(() => simulateRun(Number.NaN)).toThrow(/finite seed/);
  });
});

describe('summarize', () => {
  const makeResult = (
    status: RunResult['status'],
    elapsedSeconds: number,
    hp: number,
    shards: number,
    kills: number,
  ): RunResult => ({
    seed: 1,
    status,
    elapsedSeconds,
    hp,
    shards,
    kills,
    enemiesLeft: 0,
  });

  it('aggregates wins, losses and averages', () => {
    const summary = summarize([
      makeResult('won', 45, 80, 20, 30),
      makeResult('won', 40, 60, 10, 20),
      makeResult('lost', 20, 0, 5, 8),
      makeResult('timeout', 47, 30, 2, 4),
    ]);

    expect(summary.runs).toBe(4);
    expect(summary.wins).toBe(2);
    expect(summary.losses).toBe(1);
    expect(summary.timeouts).toBe(1);
    expect(summary.winRate).toBe(0.5);
    expect(summary.avgSeconds).toBeCloseTo(38, 10);
    expect(summary.avgHp).toBeCloseTo(42.5, 10);
    expect(summary.avgShards).toBeCloseTo(9.25, 10);
    expect(summary.avgKills).toBeCloseTo(15.5, 10);
  });

  it('rejects an empty batch', () => {
    expect(() => summarize([])).toThrow(/at least one/);
  });
});
