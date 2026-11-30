import { describe, expect, it } from 'vitest';
import { weaponDefinitions } from '../../src/data/weapons';
import {
  botBuilds,
  buildWeapons,
  simulateFullRun,
  startingWeaponsFor,
  summarizeFull,
} from '../../tools/run-sim';
import type { FullRunResult } from '../../tools/run-sim';

describe('startingWeaponsFor', () => {
  it('starts every run with the Spark Wand', () => {
    expect(startingWeaponsFor('none', [])).toEqual(['sparkWand']);
    expect(startingWeaponsFor('fire', [])).toEqual(['sparkWand', 'fireball']);
    expect(startingWeaponsFor('guard', [])).toEqual(['sparkWand', 'orbitBlades']);
  });

  it('maps every tag build to a weapon with the same tag', () => {
    for (const build of botBuilds) {
      if (build === 'none') {
        continue;
      }

      expect(weaponDefinitions[buildWeapons[build]].tag).toBe(build);
    }
  });

  it('adds the tree weapons after the tag weapon without duplicates', () => {
    expect(startingWeaponsFor('fire', ['fireball', 'orbitBlades', 'chainLightning'])).toEqual([
      'sparkWand',
      'fireball',
      'orbitBlades',
      'chainLightning',
    ]);
  });

  it('never exceeds four weapon slots', () => {
    for (const build of botBuilds) {
      const weapons = startingWeaponsFor(build, ['fireball', 'orbitBlades', 'chainLightning']);

      expect(weapons.length).toBeLessThanOrEqual(4);
      expect(new Set(weapons).size).toBe(weapons.length);
    }
  });
});

describe('simulateFullRun', () => {
  it('is deterministic for the same seed, build and tree', () => {
    const first = simulateFullRun(3, { build: 'fire', tree: 'full' });
    const second = simulateFullRun(3, { build: 'fire', tree: 'full' });

    expect(second).toEqual(first);
  });

  it('returns a complete result for a full run', () => {
    const result = simulateFullRun(3, { tree: 'full' });

    expect(result.seed).toBe(3);
    expect(result.tree).toBe('full');
    expect(['won', 'lost', 'timeout']).toContain(result.status);
    expect(result.roomsCleared).toBeGreaterThanOrEqual(0);
    expect(result.roomsCleared).toBeLessThanOrEqual(12);
    expect(result.lastRoomIndex).toBeGreaterThanOrEqual(0);
    expect(result.lastRoomIndex).toBeLessThan(12);
    expect(result.bossesDefeated).toBeGreaterThanOrEqual(0);
    expect(result.bossesDefeated).toBeLessThanOrEqual(3);
    expect(result.elapsedSeconds).toBeGreaterThan(0);
    expect(result.hp).toBeGreaterThanOrEqual(0);
    expect(result.weapons).toBeGreaterThanOrEqual(1);
    expect(result.weapons).toBeLessThanOrEqual(4);
    expect(result.upgrades).toBeGreaterThanOrEqual(0);
  });

  it('carries the run past the first biome with a full tree', () => {
    const result = simulateFullRun(3, { tree: 'full' });

    // The bot dies in the last biome in most seeds; reaching the second one
    // proves that rooms, portals and the boss transition all ran.
    expect(result.lastRoomIndex).toBeGreaterThanOrEqual(4);
  });

  it('stops a boss fight at the cap instead of hanging', () => {
    // A one-second boss cap cannot kill a boss, so the run ends as a timeout
    // in the first boss arena. The tree keeps the bot alive until then.
    const result = simulateFullRun(3, { tree: 'full', bossMaxSeconds: 1 });

    expect(result.status).toBe('timeout');
    expect(result.lastRoomIndex).toBe(3);
    expect(result.bossesDefeated).toBe(0);
    expect(result.roomsCleared).toBe(3);
  });

  it('rejects a non-finite seed', () => {
    expect(() => simulateFullRun(Number.NaN)).toThrow(/finite seed/);
  });
});

describe('summarizeFull', () => {
  const makeResult = (
    status: FullRunResult['status'],
    roomsCleared: number,
    lastRoomIndex: number,
    bossesDefeated: number,
    elapsedSeconds: number,
    hp: number,
    shards: number,
  ): FullRunResult => ({
    seed: 1,
    build: 'none',
    tree: 'full',
    status,
    roomsCleared,
    lastRoomIndex,
    bossesDefeated,
    elapsedSeconds,
    hp,
    shards,
    weapons: 2,
    upgrades: 3,
  });

  it('aggregates wins, timeouts, averages and the death biomes', () => {
    const summary = summarizeFull([
      makeResult('won', 12, 11, 3, 400, 50, 500),
      makeResult('lost', 7, 7, 1, 300, 0, 200),
      makeResult('timeout', 3, 3, 0, 150, 40, 100),
    ]);

    expect(summary.runs).toBe(3);
    expect(summary.wins).toBe(1);
    expect(summary.losses).toBe(1);
    expect(summary.timeouts).toBe(1);
    expect(summary.winRate).toBeCloseTo(1 / 3, 10);
    expect(summary.avgRoomsCleared).toBeCloseTo(22 / 3, 10);
    expect(summary.avgSeconds).toBeCloseTo(850 / 3, 10);
    expect(summary.avgHp).toBeCloseTo(30, 10);
    expect(summary.avgShards).toBeCloseTo(800 / 3, 10);
    expect(summary.avgBosses).toBeCloseTo(4 / 3, 10);
    // Room 7 is the last room of biome 2, room 3 of biome 1.
    expect(summary.deathsByBiome).toEqual([1, 1, 0]);
  });

  it('rejects an empty batch', () => {
    expect(() => summarizeFull([])).toThrow(/at least one/);
  });
});
