import { botConfig } from '../src/data/bot';
import type { RunResult } from './simulate';
import { simulateRun, summarize } from './simulate';

function readIntArg(args: readonly string[], name: string, fallback: number, min: number): number {
  const prefix = `--${name}=`;
  const arg = args.find((item) => item.startsWith(prefix));

  if (arg === undefined) {
    return fallback;
  }

  const value = Number(arg.slice(prefix.length));

  if (!Number.isInteger(value) || value < min) {
    throw new Error(`--${name} must be an integer >= ${min}, got ${arg.slice(prefix.length)}`);
  }

  return value;
}

function formatRow(index: number, result: RunResult): string {
  return [
    String(index).padStart(3),
    String(result.seed).padStart(5),
    result.status.padEnd(7),
    result.elapsedSeconds.toFixed(1).padStart(5),
    result.hp.toFixed(0).padStart(4),
    String(result.shards).padStart(7),
    String(result.kills).padStart(6),
    String(result.enemiesLeft).padStart(6),
  ].join('  ');
}

function main(): void {
  const args = process.argv.slice(2);
  const runs = readIntArg(args, 'runs', botConfig.defaultRuns, 1);
  const firstSeed = readIntArg(args, 'seed', botConfig.defaultSeed, 0);
  const results: RunResult[] = [];

  for (let index = 0; index < runs; index += 1) {
    results.push(simulateRun(firstSeed + index));
  }

  const summary = summarize(results);

  console.info('ECHO balance bot (stub policy)');
  console.info(`runs=${runs} seeds=${firstSeed}..${firstSeed + runs - 1}`);
  console.info('  #   seed  result    time    hp   shards  kills    left');
  results.forEach((result, index) => {
    console.info(formatRow(index + 1, result));
  });
  console.info('---');
  console.info(
    `wins ${summary.wins}/${summary.runs} (${(summary.winRate * 100).toFixed(1)}%), ` +
      `losses ${summary.losses}, timeouts ${summary.timeouts}`,
  );
  console.info(
    `avg time ${summary.avgSeconds.toFixed(1)} s, avg hp ${summary.avgHp.toFixed(1)}, ` +
      `avg shards ${summary.avgShards.toFixed(1)}, avg kills ${summary.avgKills.toFixed(1)}`,
  );
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
