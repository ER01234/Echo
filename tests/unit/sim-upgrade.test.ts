import { describe, expect, it } from 'vitest';
import { palette } from '../../src/data/palette';
import { playerStats } from '../../src/data/player';
import { rarityLuckTiers, rarityPaletteKeys, rarityWeights, rarities } from '../../src/data/rarity';
import type { Rarity } from '../../src/data/rarity';
import { upgradeChoiceConfig } from '../../src/data/upgrade-choice';
import { upgradeUi } from '../../src/data/upgrade-ui';
import { upgradeDefinitions } from '../../src/data/upgrades';
import type { UpgradeDefinition } from '../../src/data/upgrades';
import { createPlayer } from '../../src/sim/player';
import type { PlayerState } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import {
  applyUpgrade,
  createUpgradeChoice,
  rarityWeightsFor,
  rollRarity,
  rollUpgradeChoices,
} from '../../src/sim/upgrade';
import { World } from '../../src/sim/world';

const SAMPLE_SIZE = 20000;
const pool = Object.values(upgradeDefinitions);

function sampleRarities(luck: number, seed = 12345): Record<Rarity, number> {
  const rng = new Rng(seed);
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };

  for (let i = 0; i < SAMPLE_SIZE; i += 1) {
    counts[rollRarity(rng, luck)] += 1;
  }

  return counts;
}

function share(counts: Record<Rarity, number>, rarity: Rarity): number {
  return counts[rarity] / SAMPLE_SIZE;
}

function makePlayer(): PlayerState {
  const world = new World({ seed: 1 });
  const player = createPlayer(world);

  if (player === null) {
    throw new Error('test world could not spawn a player');
  }

  return player;
}

describe('rarity data', () => {
  it('keeps the documented base weights summing to one', () => {
    const total = rarities.reduce((sum, rarity) => sum + rarityWeights[rarity], 0);

    expect(total).toBeCloseTo(1, 10);
    expect(rarityWeights.common).toBeCloseTo(0.6, 10);
    expect(rarityWeights.rare).toBeCloseTo(0.28, 10);
    expect(rarityWeights.epic).toBeCloseTo(0.1, 10);
    expect(rarityWeights.legendary).toBeCloseTo(0.02, 10);
  });

  it('maps every rarity to a palette colour and a card label', () => {
    for (const rarity of rarities) {
      expect(rarityPaletteKeys[rarity]).toBeDefined();
      expect(palette[rarityPaletteKeys[rarity]]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(upgradeUi.rarityLabels[rarity].length).toBeGreaterThan(0);
      expect(rarityLuckTiers[rarity]).toBeGreaterThanOrEqual(0);
    }
  });

  it('seeds a pool that covers every rarity', () => {
    for (const rarity of rarities) {
      expect(
        pool.some((upgrade) => upgrade.rarity === rarity),
        `no ${rarity} upgrade in the starter pool`,
      ).toBe(true);
    }
  });
});

describe('rarity distribution', () => {
  it('matches the base weights at luck 0', () => {
    const counts = sampleRarities(0);

    for (const rarity of rarities) {
      expect(Math.abs(share(counts, rarity) - rarityWeights[rarity])).toBeLessThan(0.015);
    }
  });

  it('shifts weight from common to higher rarities as luck grows', () => {
    const base = sampleRarities(0);
    const lucky = sampleRarities(1);

    expect(share(lucky, 'common')).toBeLessThan(share(base, 'common'));
    expect(share(lucky, 'rare')).toBeGreaterThan(share(base, 'rare'));
    expect(share(lucky, 'epic')).toBeGreaterThan(share(base, 'epic'));
    expect(share(lucky, 'legendary')).toBeGreaterThan(share(base, 'legendary'));
  });

  it('never makes common cards more likely with luck', () => {
    expect(rarityWeightsFor(0)).toEqual(rarityWeights);
    expect(rarityWeightsFor(0.5).common).toBeCloseTo(rarityWeights.common, 12);
    expect(rarityWeightsFor(2).common).toBeCloseTo(rarityWeights.common, 12);
    expect(rarityWeightsFor(0.5).legendary).toBeGreaterThan(rarityWeights.legendary);
  });

  it('treats negative luck as no luck and rejects non-finite luck', () => {
    expect(rarityWeightsFor(-1)).toEqual(rarityWeightsFor(0));
    expect(() => rarityWeightsFor(Number.NaN)).toThrow(/luck must be finite/i);
  });
});

describe('upgrade choice', () => {
  it('offers the configured number of distinct upgrades', () => {
    const choice = createUpgradeChoice(42, 0, 0);
    const ids = new Set(choice.map((upgrade) => upgrade.id));

    expect(choice).toHaveLength(upgradeChoiceConfig.cards);
    expect(ids.size).toBe(choice.length);

    const poolIds = new Set<string>(pool.map((upgrade) => upgrade.id));

    for (const upgrade of choice) {
      expect(poolIds.has(upgrade.id)).toBe(true);
    }
  });

  it('is deterministic for the same seed and room', () => {
    expect(createUpgradeChoice(42, 3, 0)).toEqual(createUpgradeChoice(42, 3, 0));
  });

  it('changes with the seed and the room index', () => {
    const ids = (seed: number, room: number): string[] =>
      createUpgradeChoice(seed, room, 0).map((upgrade) => upgrade.id);

    expect(ids(42, 0)).not.toEqual(ids(43, 0));
    expect(ids(42, 0)).not.toEqual(ids(42, 1));
  });

  it('never repeats an upgrade across many seeds and rooms', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const choice = createUpgradeChoice(seed, seed % 7, (seed % 5) / 10);
      const ids = new Set(choice.map((upgrade) => upgrade.id));

      expect(ids.size, `seed ${seed}`).toBe(choice.length);
    }
  });

  it('returns the whole pool once when it is smaller than the offer', () => {
    const smallPool = [upgradeDefinitions.thickHide, upgradeDefinitions.quickSteps];
    const choice = rollUpgradeChoices(smallPool, 3, 0, new Rng(7));

    expect(choice).toHaveLength(2);
    expect(choice.map((upgrade) => upgrade.id).sort()).toEqual(['quickSteps', 'thickHide']);
  });

  it('falls back to any remaining rarity when the rolled one is exhausted', () => {
    const onlyCommon = [upgradeDefinitions.thickHide, upgradeDefinitions.honedEdge];
    const choice = rollUpgradeChoices(onlyCommon, 2, 0, new Rng(11));

    expect(choice).toHaveLength(2);
    expect(choice.every((upgrade) => upgrade.rarity === 'common')).toBe(true);
  });

  it('does not repeat an id even if the caller passes duplicate entries', () => {
    const duplicated = [
      upgradeDefinitions.thickHide,
      upgradeDefinitions.thickHide,
      upgradeDefinitions.quickSteps,
    ];
    const choice = rollUpgradeChoices(duplicated, 2, 0, new Rng(3));

    expect(new Set(choice.map((upgrade) => upgrade.id)).size).toBe(2);
  });

  it('returns an empty offer for an empty pool', () => {
    expect(rollUpgradeChoices([], 3, 0, new Rng(1))).toEqual([]);
  });

  it('rejects invalid counts, seeds and room indexes', () => {
    expect(() => rollUpgradeChoices(pool, 0, 0, new Rng(1))).toThrow(/positive integer/i);
    expect(() => rollUpgradeChoices(pool, 1.5, 0, new Rng(1))).toThrow(/positive integer/i);
    expect(() => createUpgradeChoice(Number.NaN, 0, 0)).toThrow(/seed must be finite/i);
    expect(() => createUpgradeChoice(1, -1, 0)).toThrow(/room index/i);
  });
});

describe('applying an upgrade', () => {
  it('adds the upgrade modifiers to the stat block', () => {
    const player = makePlayer();

    applyUpgrade(player, upgradeDefinitions.honedEdge);

    expect(player.stats.get('damage')).toBeCloseTo(playerStats.damage * 1.1, 10);
  });

  it('raises max HP and heals by the same amount', () => {
    const player = makePlayer();
    const beforeHp = player.entity.hp;
    const beforeMaxHp = player.entity.maxHp;

    applyUpgrade(player, upgradeDefinitions.thickHide);

    expect(player.stats.get('maxHp')).toBe(beforeMaxHp + 20);
    expect(player.entity.maxHp).toBe(beforeMaxHp + 20);
    expect(player.entity.hp).toBe(beforeHp + 20);
  });

  it('stacks the same upgrade twice', () => {
    const player = makePlayer();

    applyUpgrade(player, upgradeDefinitions.thickHide);
    applyUpgrade(player, upgradeDefinitions.thickHide);

    expect(player.entity.maxHp).toBe(playerStats.maxHp + 40);
    expect(player.entity.hp).toBe(playerStats.maxHp + 40);
  });

  it('records every picked upgrade id for the Echo snapshot', () => {
    const player = makePlayer();

    applyUpgrade(player, upgradeDefinitions.honedEdge);
    applyUpgrade(player, upgradeDefinitions.thickHide);

    expect(player.upgrades).toEqual(['honedEdge', 'thickHide']);
  });

  it('copies picked upgrades into a player created for the next room', () => {
    const picked = ['honedEdge', 'wideMagnet'];
    const world = new World({ seed: 2 });
    const player = createPlayer(world, { upgrades: picked });

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    expect(player.upgrades).toEqual(picked);
    player.upgrades.push('quickSteps');
    expect(picked).toEqual(['honedEdge', 'wideMagnet']);
  });

  it('clamps current HP when a modifier lowers max HP', () => {
    const player = makePlayer();
    const drain: UpgradeDefinition = {
      id: 'drainTest',
      name: 'Test drain',
      kind: 'mutation',
      rarity: 'rare',
      tags: [],
      description: 'test',
      modifiers: [{ stat: 'maxHp', kind: 'flat', value: -50 }],
    };

    applyUpgrade(player, drain);

    expect(player.entity.maxHp).toBe(playerStats.maxHp - 50);
    expect(player.entity.hp).toBe(playerStats.maxHp - 50);
  });

  it('applies integer pierce from the data', () => {
    const player = makePlayer();

    applyUpgrade(player, upgradeDefinitions.piercingBolt);

    expect(player.stats.get('pierce')).toBe(1);
  });
});
