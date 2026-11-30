import { writeFileSync } from 'node:fs';
import { botConfig } from '../src/data/bot';
import { botBuilds, simulateFullRun, summarizeFull } from './run-sim';
import type { BotBuild, FullRunResult, RunTree } from './run-sim';
import { simulateRun, summarize } from './simulate';
import type { RunResult } from './simulate';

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

function readValueArg(args: readonly string[], name: string): string | null {
  const prefix = `--${name}=`;
  const arg = args.find((item) => item.startsWith(prefix));

  return arg === undefined ? null : arg.slice(prefix.length);
}

function readBuild(args: readonly string[]): BotBuild | null {
  const value = readValueArg(args, 'build');

  if (value === null) {
    return null;
  }

  if (!(botBuilds as readonly string[]).includes(value)) {
    throw new Error(`--build must be one of ${botBuilds.join(', ')}, got "${value}"`);
  }

  return value as BotBuild;
}

function readTree(args: readonly string[]): RunTree {
  const value = readValueArg(args, 'tree');

  if (value === null) {
    return 'none';
  }

  if (value !== 'none' && value !== 'full') {
    throw new Error(`--tree must be "none" or "full", got "${value}"`);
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

function formatFullRow(index: number, result: FullRunResult): string {
  return [
    String(index).padStart(3),
    String(result.seed).padStart(5),
    result.status.padEnd(7),
    `${result.roomsCleared}/12`.padStart(6),
    result.elapsedSeconds.toFixed(1).padStart(6),
    result.hp.toFixed(0).padStart(4),
    String(result.shards).padStart(6),
    String(result.bossesDefeated).padStart(6),
  ].join('  ');
}

function formatSummaryRow(build: BotBuild, results: readonly FullRunResult[]): string {
  const summary = summarizeFull(results);
  const deaths = summary.deathsByBiome.map((count) => String(count).padStart(2)).join('/');
  const rate = `${(summary.winRate * 100).toFixed(1)}%`;

  return [
    build.padEnd(9),
    `${summary.wins}/${summary.runs}`.padStart(7),
    rate.padStart(7),
    summary.avgRoomsCleared.toFixed(1).padStart(5),
    summary.avgSeconds.toFixed(0).padStart(6),
    summary.avgHp.toFixed(0).padStart(4),
    summary.avgShards.toFixed(0).padStart(6),
    summary.avgBosses.toFixed(1).padStart(6),
    deaths.padStart(11),
  ].join('  ');
}

function toCsv(rows: readonly FullRunResult[]): string {
  const header =
    'build,tree,seed,status,rooms_cleared,last_room,bosses,time,hp,shards,weapons,upgrades';

  return [
    header,
    ...rows.map((row) =>
      [
        row.build,
        row.tree,
        row.seed,
        row.status,
        row.roomsCleared,
        row.lastRoomIndex,
        row.bossesDefeated,
        row.elapsedSeconds.toFixed(1),
        row.hp.toFixed(1),
        row.shards,
        row.weapons,
        row.upgrades,
      ].join(','),
    ),
  ].join('\n');
}

/** One room with the stub bot, the pre-5.5 metric. */
function runRoomMode(runs: number, firstSeed: number): void {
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

/** All rooms and biomes with the carried build, the task 5.5 metric. */
function runFullMode(args: readonly string[], runs: number, firstSeed: number): void {
  const tree = readTree(args);
  const builds: BotBuild[] = args.includes('--builds')
    ? [...botBuilds]
    : [readBuild(args) ?? 'none'];
  const csvPath = readValueArg(args, 'csv');
  const rows: FullRunResult[] = [];

  console.info('ECHO balance bot (full run)');
  console.info(`runs=${runs} seeds=${firstSeed}..${firstSeed + runs - 1} tree=${tree}`);
  console.info('build      wins   rate  depth  time    hp  shards bosses  deaths 1/2/3');

  for (const build of builds) {
    const results = Array.from({ length: runs }, (_, index) =>
      simulateFullRun(firstSeed + index, { build, tree }),
    );

    rows.push(...results);
    console.info(formatSummaryRow(build, results));

    if (builds.length === 1) {
      console.info('  #   seed  result   rooms    time    hp  shards bosses');
      results.forEach((result, index) => {
        console.info(formatFullRow(index + 1, result));
      });
    }
  }

  console.info('---');
  console.info(
    'depth = среднее число пройденных комнат, deaths 1/2/3 = где закончились неудачные забеги ' +
      '(биом 1/2/3)',
  );

  if (csvPath !== null) {
    writeFileSync(csvPath, toCsv(rows), 'utf8');
    console.info(`csv: ${csvPath}`);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const runs = readIntArg(args, 'runs', botConfig.defaultRuns, 1);
  const firstSeed = readIntArg(args, 'seed', botConfig.defaultSeed, 0);

  if (args.includes('--full')) {
    runFullMode(args, runs, firstSeed);
    return;
  }

  runRoomMode(runs, firstSeed);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
