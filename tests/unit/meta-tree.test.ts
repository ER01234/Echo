import { describe, expect, it } from 'vitest';
import { metaNodeIds } from '../../src/data/meta-tree';
import { playerLimits, playerStats } from '../../src/data/player';
import { createDefaultSave, loadSave, writeSave } from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';
import {
  buyNode,
  metaBranchOrder,
  metaRunBonuses,
  nextNodeInBranch,
  nodeState,
} from '../../src/meta/tree';
import { StatBlock } from '../../src/sim/stat-block';

function createMemoryStorage(): SaveStorage & { readonly values: Map<string, string> } {
  const values = new Map<string, string>();

  return {
    values,
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      values.set(key, value);
    },
  };
}

function saveWith(shards: number, nodes: readonly string[] = []) {
  const save = createDefaultSave();

  save.meta.shards = shards;
  save.meta.purchasedNodes = [...nodes];

  return save;
}

describe('nodeState', () => {
  it('marks a first-tier node as expensive until the wallet is full enough', () => {
    expect(nodeState(saveWith(0), 'sturdyBones')).toBe('expensive');
    expect(nodeState(saveWith(29), 'sturdyBones')).toBe('expensive');
    expect(nodeState(saveWith(30), 'sturdyBones')).toBe('available');
  });

  it('locks the deeper tiers behind their prerequisite', () => {
    expect(nodeState(saveWith(999), 'swiftStep')).toBe('locked');
    expect(nodeState(saveWith(999, ['sturdyBones']), 'swiftStep')).toBe('available');
    expect(nodeState(saveWith(999, ['sturdyBones', 'swiftStep']), 'thickHide')).toBe('available');
  });

  it('reports bought nodes as owned regardless of the wallet', () => {
    expect(nodeState(saveWith(0, ['sturdyBones']), 'sturdyBones')).toBe('owned');
  });

  it('reports unknown ids separately', () => {
    expect(nodeState(saveWith(999), 'hacker')).toBe('unknown');
  });

  it('survives a broken save instead of throwing', () => {
    const broken = {
      schemaVersion: 1,
      meta: { shards: Number.NaN, memory: 0, purchasedNodes: 'nope' },
      echoes: [],
    } as unknown as ReturnType<typeof createDefaultSave>;

    expect(nodeState(broken, 'sturdyBones')).toBe('expensive');
  });
});

describe('buyNode', () => {
  it('spends shards and records the node', () => {
    const save = saveWith(100);
    const result = buyNode(save, 'sturdyBones');

    expect(result.bought).toBe(true);
    expect(result.state).toBe('owned');
    expect(result.spent).toBe(30);
    expect(result.save.meta.shards).toBe(70);
    expect(result.save.meta.purchasedNodes).toEqual(['sturdyBones']);
  });

  it('never mutates the input document', () => {
    const save = saveWith(100);
    const before = JSON.parse(JSON.stringify(save)) as typeof save;

    buyNode(save, 'sturdyBones');

    expect(save).toEqual(before);
  });

  it('refuses an unknown node', () => {
    const result = buyNode(saveWith(100), 'hacker');

    expect(result.bought).toBe(false);
    expect(result.state).toBe('unknown');
    expect(result.save.meta.shards).toBe(100);
  });

  it('refuses to buy the same node twice', () => {
    const first = buyNode(saveWith(100), 'sturdyBones');
    const second = buyNode(first.save, 'sturdyBones');

    expect(second.bought).toBe(false);
    expect(second.state).toBe('owned');
    expect(second.save.meta.shards).toBe(70);
    expect(second.save.meta.purchasedNodes).toEqual(['sturdyBones']);
  });

  it('refuses a node whose prerequisite is missing', () => {
    const result = buyNode(saveWith(999), 'swiftStep');

    expect(result.bought).toBe(false);
    expect(result.state).toBe('locked');
    expect(result.save.meta.shards).toBe(999);
  });

  it('refuses a node that costs more than the wallet', () => {
    const result = buyNode(saveWith(30, ['sturdyBones']), 'swiftStep');

    expect(result.bought).toBe(false);
    expect(result.state).toBe('expensive');
    expect(result.save.meta.purchasedNodes).toEqual(['sturdyBones']);
  });

  it('opens the next tier after a purchase', () => {
    const first = buyNode(saveWith(200), 'sturdyBones');
    const second = buyNode(first.save, 'swiftStep');

    expect(second.bought).toBe(true);
    expect(first.save.meta.shards).toBe(170);
    expect(second.save.meta.shards).toBe(95);
    expect(second.save.meta.purchasedNodes).toEqual(['sturdyBones', 'swiftStep']);
  });

  it('cleans hostile saves before buying', () => {
    const hostile = {
      schemaVersion: 3,
      meta: { shards: 90.7, memory: 0, purchasedNodes: ['sturdyBones', 'sturdyBones', 5] },
      echoes: [],
      hub: { characterId: 'chronicler', selectedEchoAt: null, noEcho: false },
    } as unknown as ReturnType<typeof createDefaultSave>;
    const result = buyNode(hostile, 'swiftStep');

    expect(result.bought).toBe(true);
    expect(result.save.meta.purchasedNodes).toEqual(['sturdyBones', 'swiftStep']);
    expect(result.save.meta.shards).toBe(15);
  });
});

describe('nextNodeInBranch', () => {
  it('points at the first unbought tier', () => {
    expect(nextNodeInBranch(saveWith(0), 'survival')?.id).toBe('sturdyBones');
    expect(nextNodeInBranch(saveWith(0, ['sturdyBones']), 'survival')?.id).toBe('swiftStep');
  });

  it('returns null when a branch is complete', () => {
    const complete = saveWith(0, [
      'sturdyBones',
      'swiftStep',
      'thickHide',
      'secondWind',
      'lastBastion',
    ]);

    expect(nextNodeInBranch(complete, 'survival')).toBeNull();
  });

  it('covers every branch in the UI order', () => {
    expect(metaBranchOrder).toHaveLength(4);

    for (const branch of metaBranchOrder) {
      expect(nextNodeInBranch(saveWith(0), branch)?.branch).toBe(branch);
    }
  });
});

describe('metaRunBonuses', () => {
  it('gives nothing for an empty or unknown list', () => {
    const empty = metaRunBonuses([]);
    const junk = metaRunBonuses(['hacker', '', 'fortune', 'unknown']);

    expect(empty.playerModifiers).toEqual([]);
    expect(empty.echoModifiers).toEqual([]);
    expect(empty.startingWeapons).toEqual([]);
    expect(empty.echoPower).toBe(0);
    expect(empty.revives).toBe(0);
    expect(empty.extraChoices).toBe(0);
    expect(empty.shardMultiplier).toBe(1);
    expect(junk.playerModifiers).toHaveLength(1);
  });

  it('turns stat nodes into modifiers tagged with the node id', () => {
    const bonuses = metaRunBonuses(['sturdyBones']);

    expect(bonuses.playerModifiers).toEqual([
      { stat: 'maxHp', kind: 'flat', value: 10, source: 'sturdyBones' },
    ]);
  });

  it('aggregates several nodes in registry order', () => {
    const bonuses = metaRunBonuses(['thickHide', 'sturdyBones', 'swiftStep']);

    expect(bonuses.playerModifiers.map((modifier) => modifier.source)).toEqual([
      'sturdyBones',
      'swiftStep',
      'thickHide',
    ]);
  });

  it('collects starting weapons without duplicates or overflow', () => {
    expect(metaRunBonuses(['fireStart']).startingWeapons).toEqual(['fireball']);
    expect(metaRunBonuses(['orbitStart', 'fireStart']).startingWeapons).toEqual([
      'fireball',
      'orbitBlades',
    ]);
    expect(metaRunBonuses(['fireStart', 'fireStart']).startingWeapons).toEqual(['fireball']);
    expect(metaRunBonuses(metaNodeIds).startingWeapons.length).toBeLessThanOrEqual(
      playerLimits.maxWeapons - 1,
    );
  });

  it('adds up the Echo power nodes and collects Echo stats', () => {
    const bonuses = metaRunBonuses([
      'strongMemory',
      'phantomRhythm',
      'deepMemory',
      'phantomMight',
      'eternalMemory',
    ]);

    expect(bonuses.echoPower).toBeCloseTo(0.5);
    expect(bonuses.echoModifiers).toEqual([
      { stat: 'attackSpeed', kind: 'addPct', value: 0.15, source: 'phantomRhythm' },
      { stat: 'damage', kind: 'addPct', value: 0.2, source: 'phantomMight' },
    ]);
  });

  it('grants the revive and the fourth card from their nodes', () => {
    expect(metaRunBonuses(['secondWind']).revives).toBe(1);
    expect(metaRunBonuses(['wideChoice']).extraChoices).toBe(1);
    expect(metaRunBonuses(['secondWind', 'wideChoice']).revives).toBe(1);
    expect(metaRunBonuses(['secondWind', 'wideChoice']).extraChoices).toBe(1);
  });

  it('counts a duplicated node once', () => {
    const bonuses = metaRunBonuses(['secondWind', 'secondWind', 'wideChoice', 'wideChoice']);

    expect(bonuses.revives).toBe(1);
    expect(bonuses.extraChoices).toBe(1);
  });

  it('turns the shard node into a multiplier', () => {
    expect(metaRunBonuses(['scavenger']).shardMultiplier).toBeCloseTo(1.15);
    expect(metaRunBonuses(['goldenTouch']).shardMultiplier).toBeCloseTo(1.25);
    expect(metaRunBonuses(['scavenger', 'goldenTouch']).shardMultiplier).toBeCloseTo(1.4);
  });

  it('applies the player modifiers to the starting stat block', () => {
    const bonuses = metaRunBonuses(['sturdyBones', 'swiftStep', 'whetstone']);
    const stats = new StatBlock(playerStats);

    stats.addModifiers(bonuses.playerModifiers);

    expect(stats.get('maxHp')).toBe(playerStats.maxHp + 10);
    expect(stats.get('moveSpeed')).toBeCloseTo(playerStats.moveSpeed * 1.08);
    expect(stats.get('damage')).toBeCloseTo(playerStats.damage * 1.08);
  });
});

describe('purchases through the save layer', () => {
  it('keeps a purchase after a write and a reload', () => {
    const storage = createMemoryStorage();
    const first = buyNode(saveWith(100), 'fireStart');

    expect(first.bought).toBe(true);
    expect(writeSave(storage, first.save)).toBe(true);

    const loaded = loadSave(storage).save;

    expect(loaded.meta.shards).toBe(65);
    expect(nodeState(loaded, 'fireStart')).toBe('owned');
    expect(nodeState(loaded, 'orbitStart')).toBe('expensive');
    expect(metaRunBonuses(loaded.meta.purchasedNodes).startingWeapons).toEqual(['fireball']);
  });

  it('keeps the hub selection while buying a node', () => {
    const storage = createMemoryStorage();
    const save = saveWith(100);

    save.hub = { ...save.hub, characterId: 'chronicler', selectedEchoAt: 4242, noEcho: false };
    writeSave(storage, buyNode(save, 'instinct').save);

    const loaded = loadSave(storage).save;

    expect(loaded.hub.selectedEchoAt).toBe(4242);
    expect(loaded.meta.purchasedNodes).toEqual(['instinct']);
  });
});
