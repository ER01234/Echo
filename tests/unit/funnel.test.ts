import { describe, expect, it } from 'vitest';
import { metaNodes } from '../../src/data/meta-tree';
import { saveLimits } from '../../src/data/save';
import { computeRunRewards, grantRunRewards } from '../../src/meta/reward';
import { createDefaultSave } from '../../src/meta/save';
import { buyNode, cheapestFirstNodeCost, hasOwnedNode, nodeState } from '../../src/meta/tree';
import { simulateRun } from '../../tools/simulate';

/**
 * Funnel test for task 3.9: a first run must always end with an affordable
 * first meta node. The guarantee tops the wallet up to `cheapestFirstNodeCost`
 * and disappears after the first purchase, so it cannot be farmed.
 */
function firstRunRewards(shardsCollected: number, walletShards = 0) {
  return computeRunRewards({
    outcome: 'death',
    shardsCollected,
    roomIndex: 0,
    walletShards,
    guaranteeFirstNode: true,
    firstNodeCost: cheapestFirstNodeCost(),
  });
}

describe('first-node funnel data', () => {
  it('uses the price of the cheapest first-tier node', () => {
    const cost = cheapestFirstNodeCost();
    const firstTier = metaNodes.filter((node) => node.requires === null);

    expect(cost).toBe(30);
    expect(firstTier.length).toBeGreaterThan(0);

    for (const node of firstTier) {
      expect(node.cost).toBeGreaterThanOrEqual(cost);
    }
  });

  it('counts only known nodes as owned', () => {
    const save = createDefaultSave();

    expect(hasOwnedNode(save)).toBe(false);

    save.meta.purchasedNodes = ['ghost'];
    expect(hasOwnedNode(save)).toBe(false);

    save.meta.purchasedNodes = ['sturdyBones'];
    expect(hasOwnedNode(save)).toBe(true);
  });
});

describe('first-run payout', () => {
  it('pays a zero-shard first run up to the first node', () => {
    const rewards = firstRunRewards(0);

    expect(rewards.collected).toBe(0);
    expect(rewards.firstNodeBonus).toBe(30);
    expect(rewards.total).toBe(30);
  });

  it('lets the player buy a first node right away', () => {
    const save = grantRunRewards(createDefaultSave(), firstRunRewards(0));

    expect(save.meta.shards).toBe(30);
    expect(nodeState(save, 'sturdyBones')).toBe('available');

    const purchase = buyNode(save, 'sturdyBones');

    expect(purchase.bought).toBe(true);
    expect(purchase.state).toBe('owned');
    expect(purchase.save.meta.shards).toBe(0);
    expect(purchase.save.meta.purchasedNodes).toEqual(['sturdyBones']);
    expect(nodeState(purchase.save, 'swiftStep')).toBe('expensive');
  });

  it('only tops up the missing part of an existing wallet', () => {
    const rewards = firstRunRewards(0, 20);

    expect(rewards.firstNodeBonus).toBe(10);
    expect(rewards.total).toBe(10);

    const save = createDefaultSave();

    save.meta.shards = 20;

    expect(grantRunRewards(save, rewards).meta.shards).toBe(30);
  });

  it('does not overpay a wallet that already reaches the price', () => {
    expect(firstRunRewards(0, 30).firstNodeBonus).toBe(0);
    expect(firstRunRewards(0, 30).total).toBe(0);
    expect(firstRunRewards(0, 40).firstNodeBonus).toBe(0);
  });

  it('does not top up a run that earns enough by itself', () => {
    const rewards = firstRunRewards(45);

    expect(rewards.firstNodeBonus).toBe(0);
    expect(rewards.total).toBe(45);
  });

  it('does nothing without the guarantee flag', () => {
    const rewards = computeRunRewards({ outcome: 'death', shardsCollected: 0, roomIndex: 0 });

    expect(rewards.firstNodeBonus).toBe(0);
    expect(rewards.total).toBe(0);
  });

  it('stops after the first purchase', () => {
    const bought = buyNode(grantRunRewards(createDefaultSave(), firstRunRewards(0)), 'sturdyBones');

    expect(hasOwnedNode(bought.save)).toBe(true);

    const next = computeRunRewards({
      outcome: 'death',
      shardsCollected: 0,
      roomIndex: 0,
      walletShards: bought.save.meta.shards,
      guaranteeFirstNode: !hasOwnedNode(bought.save),
      firstNodeCost: cheapestFirstNodeCost(),
    });

    expect(next.firstNodeBonus).toBe(0);
    expect(next.total).toBe(0);
  });

  it('cannot be inflated by a broken wallet or price', () => {
    const broken = computeRunRewards({
      outcome: 'death',
      shardsCollected: 0,
      roomIndex: 0,
      walletShards: Number.NaN,
      guaranteeFirstNode: true,
      firstNodeCost: Number.NaN,
    });
    const negative = computeRunRewards({
      outcome: 'death',
      shardsCollected: 0,
      roomIndex: 0,
      guaranteeFirstNode: true,
      firstNodeCost: -30,
    });
    const rich = computeRunRewards({
      outcome: 'death',
      shardsCollected: 0,
      roomIndex: 0,
      walletShards: saveLimits.maxCurrency,
      guaranteeFirstNode: true,
      firstNodeCost: 30,
    });

    expect(broken.firstNodeBonus).toBe(0);
    expect(negative.firstNodeBonus).toBe(0);
    expect(rich.firstNodeBonus).toBe(0);
  });

  it.each([1, 2, 3, 4, 5])('buys a node after the bot first room on seed %i', (seed) => {
    const run = simulateRun(seed);
    const rewards = computeRunRewards({
      outcome: 'death',
      shardsCollected: run.shards,
      roomIndex: 0,
      walletShards: 0,
      guaranteeFirstNode: true,
      firstNodeCost: cheapestFirstNodeCost(),
    });
    const save = grantRunRewards(createDefaultSave(), rewards);

    expect(save.meta.shards).toBeGreaterThanOrEqual(30);
    expect(nodeState(save, 'sturdyBones')).toBe('available');
    expect(buyNode(save, 'sturdyBones').bought).toBe(true);
  });
});
