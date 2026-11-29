import { describe, expect, it } from 'vitest';
import { memoryRankConfig } from '../../src/data/memory';
import type { SaveData } from '../../src/data/save';
import { buyMemoryRank, memoryEchoPower, memoryRank, memoryRankPrice } from '../../src/meta/memory';
import { createDefaultSave, sanitizeProgress } from '../../src/meta/save';

function saveWithMemory(memory: number, ranks = 0): SaveData {
  const save = createDefaultSave();

  save.meta.memory = memory;
  save.progress.memoryRanks = ranks;

  return save;
}

describe('memory rank', () => {
  it('starts at rank zero and adds no Echo power', () => {
    const save = createDefaultSave();

    expect(memoryRank(save)).toBe(0);
    expect(memoryEchoPower(memoryRank(save))).toBe(0);
    expect(memoryRankPrice()).toBe(memoryRankConfig.costPerRank);
  });

  it('spends Memory and adds Echo power one rank at a time', () => {
    const result = buyMemoryRank(saveWithMemory(2));

    expect(result.bought).toBe(true);
    expect(result.reason).toBe('bought');
    expect(result.rank).toBe(1);
    expect(result.spent).toBe(2);
    expect(result.save.meta.memory).toBe(0);
    expect(result.save.progress.memoryRanks).toBe(1);
    expect(memoryEchoPower(result.rank)).toBeCloseTo(0.1);
  });

  it('refuses the purchase without enough Memory', () => {
    const result = buyMemoryRank(saveWithMemory(1));

    expect(result.bought).toBe(false);
    expect(result.reason).toBe('not-enough-memory');
    expect(result.save.meta.memory).toBe(1);
    expect(result.save.progress.memoryRanks).toBe(0);
  });

  it('stops at the configured maximum', () => {
    const maxed = saveWithMemory(10, memoryRankConfig.maxRanks);
    const result = buyMemoryRank(maxed);

    expect(result.bought).toBe(false);
    expect(result.reason).toBe('max-rank');
    expect(result.save.meta.memory).toBe(10);
    expect(memoryEchoPower(memoryRankConfig.maxRanks)).toBeCloseTo(0.3);
  });

  it('does not mutate the input save', () => {
    const save = saveWithMemory(2);
    const before = JSON.stringify(save);

    buyMemoryRank(save);

    expect(JSON.stringify(save)).toBe(before);
  });

  it('clamps hostile ranks and power values', () => {
    expect(sanitizeProgress({ memoryRanks: 99 }).memoryRanks).toBe(memoryRankConfig.maxRanks);
    expect(sanitizeProgress({ memoryRanks: -4 }).memoryRanks).toBe(0);
    expect(sanitizeProgress({ memoryRanks: 1.9 }).memoryRanks).toBe(1);
    expect(memoryEchoPower(99)).toBeCloseTo(0.3);
    expect(memoryEchoPower(-1)).toBe(0);
    expect(memoryEchoPower(Number.NaN)).toBe(0);
  });

  it('keeps achievements and runs when a rank is bought', () => {
    const save = saveWithMemory(4);

    save.progress.achievements = ['firstBoss'];
    save.progress.runs = 7;

    const result = buyMemoryRank(save);

    expect(result.save.progress.achievements).toEqual(['firstBoss']);
    expect(result.save.progress.runs).toBe(7);
  });
});
