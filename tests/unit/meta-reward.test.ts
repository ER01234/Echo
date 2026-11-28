import { describe, expect, it } from 'vitest';
import { saveLimits } from '../../src/data/save';
import type { SaveData } from '../../src/data/save';
import { runEndConfig } from '../../src/data/run-end';
import type { RunOutcome } from '../../src/data/run-end';
import { computeRunRewards, grantRunRewards } from '../../src/meta/reward';
import type { RunRewards } from '../../src/meta/reward';
import { createDefaultSave } from '../../src/meta/save';
import { runStructure } from '../../src/sim/run';

describe('run reward tuning', () => {
  it('pays per cleared room and per defeated boss', () => {
    expect(runEndConfig.shardsPerRoom).toBe(5);
    expect(runEndConfig.bossBonus).toBe(100);
    expect(runEndConfig.depthRoomsTotal).toBe(12);
    expect(runEndConfig.depthRoomsTotal).toBe(runStructure.totalRooms);
  });
});

describe('computeRunRewards', () => {
  it('pays nothing extra for dying in the first room', () => {
    const rewards = computeRunRewards({ outcome: 'death', shardsCollected: 0, roomIndex: 0 });

    expect(rewards).toEqual({
      collected: 0,
      depthBonus: 0,
      bossBonus: 0,
      metaBonus: 0,
      firstNodeBonus: 0,
      total: 0,
    });
  });

  it('pays collected shards plus a bonus per cleared room', () => {
    const rewards = computeRunRewards({ outcome: 'death', shardsCollected: 12, roomIndex: 2 });

    expect(rewards.collected).toBe(12);
    expect(rewards.depthBonus).toBe(2 * runEndConfig.shardsPerRoom);
    expect(rewards.bossBonus).toBe(0);
    expect(rewards.total).toBe(22);
  });

  it('counts the boss room as cleared on victory', () => {
    const rewards = computeRunRewards({ outcome: 'victory', shardsCollected: 7, roomIndex: 3 });

    expect(rewards.depthBonus).toBe(4 * runEndConfig.shardsPerRoom);
    expect(rewards.bossBonus).toBe(runEndConfig.bossBonus);
    expect(rewards.total).toBe(127);
  });

  it('pays for every boss defeated before the run ended', () => {
    const secondBiomeDeath = computeRunRewards({
      outcome: 'death',
      shardsCollected: 10,
      roomIndex: 5,
      bossesDefeated: 1,
    });

    expect(secondBiomeDeath.depthBonus).toBe(5 * runEndConfig.shardsPerRoom);
    expect(secondBiomeDeath.bossBonus).toBe(runEndConfig.bossBonus);

    const fullVictory = computeRunRewards({
      outcome: 'victory',
      shardsCollected: 10,
      roomIndex: 11,
      bossesDefeated: 3,
    });

    expect(fullVictory.depthBonus).toBe(runStructure.totalRooms * runEndConfig.shardsPerRoom);
    expect(fullVictory.bossBonus).toBe(3 * runEndConfig.bossBonus);
  });

  it('clamps a hostile boss count instead of inflating the payout', () => {
    const count = (bossesDefeated: number) =>
      computeRunRewards({
        outcome: 'victory',
        shardsCollected: 0,
        roomIndex: 7,
        bossesDefeated,
      }).bossBonus;

    expect(count(-4)).toBe(0);
    expect(count(1.9)).toBe(runEndConfig.bossBonus);
    expect(count(99)).toBe(runStructure.biomesPerRun * runEndConfig.bossBonus);
    expect(count(Number.NaN)).toBe(0);
  });

  it('pays less for dying on the boss than for winning', () => {
    const death = computeRunRewards({ outcome: 'death', shardsCollected: 7, roomIndex: 3 });
    const victory = computeRunRewards({ outcome: 'victory', shardsCollected: 7, roomIndex: 3 });

    expect(death.bossBonus).toBe(0);
    expect(death.total).toBeLessThan(victory.total);
  });

  const hostileShards: Array<[string, number, number]> = [
    ['negative', -40, 0],
    ['fractional', 12.9, 12],
    ['NaN', Number.NaN, 0],
    ['Infinity', Number.POSITIVE_INFINITY, 0],
    ['huge', 1e12, saveLimits.maxCurrency],
  ];

  it.each(hostileShards)('clamps %s shards', (_label, value, expected) => {
    const rewards = computeRunRewards({ outcome: 'death', shardsCollected: value, roomIndex: 0 });

    expect(rewards.collected).toBe(expected);
  });

  const hostileRooms: Array<[string, number, number]> = [
    ['negative', -3, 0],
    ['fractional', 1.9, 1],
    ['NaN', Number.NaN, 0],
    ['Infinity', Number.POSITIVE_INFINITY, 0],
    ['huge', 99, runEndConfig.depthRoomsTotal],
  ];

  it.each(hostileRooms)('clamps a %s room index', (_label, value, expected) => {
    const rewards = computeRunRewards({ outcome: 'death', shardsCollected: 0, roomIndex: value });

    expect(rewards.depthBonus).toBe(expected * runEndConfig.shardsPerRoom);
  });

  it('never exceeds the currency cap', () => {
    const rewards = computeRunRewards({
      outcome: 'victory',
      shardsCollected: saveLimits.maxCurrency,
      roomIndex: 3,
    });

    expect(rewards.total).toBe(saveLimits.maxCurrency);
  });

  it('treats an unknown outcome as a death', () => {
    const rewards = computeRunRewards({
      outcome: 'loss' as RunOutcome,
      shardsCollected: 1,
      roomIndex: 3,
    });

    expect(rewards.bossBonus).toBe(0);
  });

  it('adds the meta-tree shard bonus to the payout', () => {
    const rewards = computeRunRewards({
      outcome: 'death',
      shardsCollected: 12,
      roomIndex: 2,
      shardMultiplier: 1.15,
    });

    // base 12 + 10 = 22, 15% is 3.3 floors to 3.
    expect(rewards.metaBonus).toBe(3);
    expect(rewards.total).toBe(25);
  });

  it('does not lose a whole shard to floating point', () => {
    // 20 * 15% is exactly 3, but 1.15 - 1 is slightly below 0.15.
    const rewards = computeRunRewards({
      outcome: 'death',
      shardsCollected: 20,
      roomIndex: 0,
      shardMultiplier: 1.15,
    });

    expect(rewards.metaBonus).toBe(3);
    expect(rewards.total).toBe(23);
  });

  it('keeps the payout unchanged for a neutral or broken multiplier', () => {
    const base = computeRunRewards({ outcome: 'death', shardsCollected: 12, roomIndex: 2 });
    const broken = [1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 'x' as unknown as number];

    for (const shardMultiplier of broken) {
      const rewards = computeRunRewards({
        outcome: 'death',
        shardsCollected: 12,
        roomIndex: 2,
        shardMultiplier,
      });

      expect(rewards.metaBonus).toBe(0);
      expect(rewards.total).toBe(base.total);
    }
  });

  it('keeps the parts and the total consistent', () => {
    const rewards = computeRunRewards({
      outcome: 'victory',
      shardsCollected: 20,
      roomIndex: 3,
      shardMultiplier: 1.5,
    });

    expect(rewards.total).toBe(
      rewards.collected +
        rewards.depthBonus +
        rewards.bossBonus +
        rewards.metaBonus +
        rewards.firstNodeBonus,
    );
  });
});

describe('grantRunRewards', () => {
  function payout(total: number): RunRewards {
    return {
      collected: total,
      depthBonus: 0,
      bossBonus: 0,
      metaBonus: 0,
      firstNodeBonus: 0,
      total,
    };
  }

  it('adds the payout to the meta currency', () => {
    const save = createDefaultSave();
    save.meta.shards = 30;
    save.meta.memory = 2;
    save.meta.purchasedNodes = ['power1'];

    const next = grantRunRewards(save, payout(45));

    expect(next.meta.shards).toBe(75);
    expect(next.meta.memory).toBe(2);
    expect(next.meta.purchasedNodes).toEqual(['power1']);
  });

  it('returns a new document and never mutates the input', () => {
    const save = createDefaultSave();
    save.meta.shards = 10;
    const before = JSON.parse(JSON.stringify(save)) as SaveData;

    const next = grantRunRewards(save, payout(5));

    expect(save).toEqual(before);
    expect(next).not.toBe(save);
    expect(next.meta).not.toBe(save.meta);
    expect(next.meta.purchasedNodes).not.toBe(save.meta.purchasedNodes);
  });

  it('clamps at the currency cap', () => {
    const save = createDefaultSave();
    save.meta.shards = saveLimits.maxCurrency - 5;

    expect(grantRunRewards(save, payout(500)).meta.shards).toBe(saveLimits.maxCurrency);
  });

  it('repairs a broken save before granting', () => {
    const broken = {
      schemaVersion: 1,
      meta: { shards: Number.NaN, memory: 0, purchasedNodes: [] },
      echoes: [],
    } as unknown as SaveData;

    expect(grantRunRewards(broken, payout(17)).meta.shards).toBe(17);
  });

  it('accumulates across runs', () => {
    let save = createDefaultSave();
    save = grantRunRewards(save, payout(20));
    save = grantRunRewards(save, payout(30));

    expect(save.meta.shards).toBe(50);
  });

  it('ignores a garbage payout instead of wiping the currency', () => {
    const save = createDefaultSave();
    save.meta.shards = 5;
    const garbage = {
      collected: Number.NaN,
      depthBonus: Number.NaN,
      bossBonus: Number.NaN,
      total: Number.NaN,
    } as RunRewards;

    expect(grantRunRewards(save, garbage).meta.shards).toBe(5);
  });
});
