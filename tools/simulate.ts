import { botConfig } from '../src/data/bot';
import { roomConfig } from '../src/data/room';
import { simConfig } from '../src/data/sim';
import { createPlayer } from '../src/sim/player';
import { createRoom } from '../src/sim/room';
import { World } from '../src/sim/world';
import { botInput } from './bot';

export type RunStatus = 'won' | 'lost' | 'timeout';

export interface RunResult {
  readonly seed: number;
  readonly status: RunStatus;
  readonly elapsedSeconds: number;
  readonly hp: number;
  readonly shards: number;
  /** Kills estimated from dropped shards (every kill drops exactly one). */
  readonly kills: number;
  readonly enemiesLeft: number;
}

export interface BalanceSummary {
  readonly runs: number;
  readonly wins: number;
  readonly losses: number;
  readonly timeouts: number;
  readonly winRate: number;
  readonly avgSeconds: number;
  readonly avgHp: number;
  readonly avgShards: number;
  readonly avgKills: number;
}

/**
 * Simulate one room with the stub bot, using the same deterministic simulation
 * the browser runs, but without Phaser or a render loop.
 */
export function simulateRun(seed: number): RunResult {
  if (!Number.isFinite(seed)) {
    throw new Error(`simulateRun needs a finite seed, got ${seed}`);
  }

  const world = new World({ seed });
  const player = createPlayer(world);

  if (player === null) {
    throw new Error('simulateRun could not spawn the player');
  }

  const room = createRoom(world, 0);
  const maxSteps = Math.ceil(
    (roomConfig.durationSeconds + botConfig.maxOvertimeSeconds) / simConfig.fixedStep,
  );
  let steps = 0;

  while (room.status === 'active' && steps < maxSteps) {
    world.step(botInput(world));
    steps += 1;
  }

  return {
    seed,
    status: room.status === 'active' ? 'timeout' : room.status,
    elapsedSeconds: room.elapsed,
    hp: player.entity.hp,
    shards: world.shardsCollected,
    kills: world.shardsCollected + world.shards.length,
    enemiesLeft: world.enemies.length,
  };
}

function average(results: readonly RunResult[], pick: (result: RunResult) => number): number {
  const total = results.reduce((sum, result) => sum + pick(result), 0);

  return total / results.length;
}

/** Aggregate a batch of runs for the CLI summary. */
export function summarize(results: readonly RunResult[]): BalanceSummary {
  if (results.length === 0) {
    throw new Error('summarize needs at least one run');
  }

  const wins = results.filter((result) => result.status === 'won').length;
  const losses = results.filter((result) => result.status === 'lost').length;
  const timeouts = results.filter((result) => result.status === 'timeout').length;

  return {
    runs: results.length,
    wins,
    losses,
    timeouts,
    winRate: wins / results.length,
    avgSeconds: average(results, (result) => result.elapsedSeconds),
    avgHp: average(results, (result) => result.hp),
    avgShards: average(results, (result) => result.shards),
    avgKills: average(results, (result) => result.kills),
  };
}
