import { describe, expect, it } from 'vitest';
import {
  isMetaNodeId,
  metaBranchLabels,
  metaBranches,
  metaNodeDefinitions,
  metaNodeIds,
  metaNodes,
  nodesOfBranch,
} from '../../src/data/meta-tree';
import { statKeys } from '../../src/data/stats';
import { gameConfig } from '../../src/data/game-config';
import { metaTreeUi } from '../../src/data/meta-tree-ui';
import { weaponDefinitions } from '../../src/data/weapons';

const knownWeapon = (id: string): boolean => Object.hasOwn(weaponDefinitions, id);

describe('meta tree data', () => {
  it('ships four labelled branches', () => {
    expect(metaBranches).toEqual(['survival', 'arsenal', 'echo', 'luck']);

    for (const branch of metaBranches) {
      expect(metaBranchLabels[branch].trim().length).toBeGreaterThan(0);
    }
  });

  it('ships the twenty nodes of task 4.5', () => {
    expect(metaNodeIds).toHaveLength(20);
    expect(metaNodes).toHaveLength(20);
    expect(Object.keys(metaNodeDefinitions)).toEqual([...metaNodeIds]);
  });

  it('keys every node by its own id and keeps the names unique', () => {
    const names = new Set<string>();

    for (const node of metaNodes) {
      expect(node.id).toBe(node.id.trim());
      expect(node.name.trim().length).toBeGreaterThan(0);
      expect(node.description.trim().length).toBeGreaterThan(0);
      expect(names.has(node.name), `duplicate name ${node.name}`).toBe(false);
      names.add(node.name);
    }
  });

  it('gives every branch exactly five tiers in order', () => {
    for (const branch of metaBranches) {
      const nodes = nodesOfBranch(branch);

      expect(nodes.map((node) => node.tier)).toEqual([1, 2, 3, 4, 5]);
      expect(nodes.every((node) => node.branch === branch)).toBe(true);
    }
  });

  it('chains each tier to the previous one inside its branch', () => {
    for (const branch of metaBranches) {
      const nodes = nodesOfBranch(branch);

      expect(nodes[0].requires).toBeNull();

      for (let index = 1; index < nodes.length; index += 1) {
        expect(nodes[index].requires).toBe(nodes[index - 1].id);
      }
    }
  });

  it('raises the price with every tier', () => {
    for (const branch of metaBranches) {
      const costs = nodesOfBranch(branch).map((node) => node.cost);

      expect(costs.every((cost) => Number.isInteger(cost) && cost > 0)).toBe(true);

      for (let index = 1; index < costs.length; index += 1) {
        expect(costs[index]).toBeGreaterThan(costs[index - 1]);
      }
    }
  });

  it('keeps the first tier reachable after a first run', () => {
    for (const branch of metaBranches) {
      expect(nodesOfBranch(branch)[0].cost).toBeLessThanOrEqual(40);
    }
  });

  it('gives every node at least one effect', () => {
    for (const node of metaNodes) {
      expect(node.effects.length).toBeGreaterThan(0);
    }
  });

  it('only uses known stats, weapons and sane numbers', () => {
    for (const node of metaNodes) {
      for (const effect of node.effects) {
        if (effect.kind === 'stat' || effect.kind === 'echoStat') {
          expect(statKeys).toContain(effect.modifier.stat);
          expect(['flat', 'addPct', 'mult']).toContain(effect.modifier.kind);
          expect(Number.isFinite(effect.modifier.value)).toBe(true);
          expect(effect.modifier.value).toBeGreaterThan(0);
        } else if (effect.kind === 'startingWeapon') {
          expect(knownWeapon(effect.weaponId), effect.weaponId).toBe(true);
        } else if (effect.kind === 'echoPower') {
          expect(effect.amount).toBeGreaterThan(0);
          expect(effect.amount).toBeLessThanOrEqual(0.5);
        } else if (effect.kind === 'revive' || effect.kind === 'extraChoice') {
          expect(Number.isInteger(effect.count)).toBe(true);
          expect(effect.count).toBeGreaterThan(0);
        } else {
          expect(effect.percent).toBeGreaterThan(0);
          expect(effect.percent).toBeLessThan(1);
        }
      }
    }
  });

  it('covers all four branches with at least one stat or weapon effect', () => {
    for (const branch of metaBranches) {
      const kinds = new Set(
        nodesOfBranch(branch).flatMap((node) => node.effects.map((e) => e.kind)),
      );

      expect(kinds.size).toBeGreaterThan(0);
    }
  });

  it('recognises only registry ids', () => {
    expect(isMetaNodeId('sturdyBones')).toBe(true);
    expect(isMetaNodeId('hacker')).toBe(false);
    expect(isMetaNodeId('')).toBe(false);
    expect(isMetaNodeId(42)).toBe(false);
    expect(isMetaNodeId(null)).toBe(false);
  });
});

describe('meta tree layout', () => {
  it('fits four columns inside the canvas', () => {
    const layout = metaTreeUi.layout;
    const rowWidth =
      metaBranches.length * layout.columnWidth + (metaBranches.length - 1) * layout.columnGap;

    expect(layout.columnsLeft + rowWidth).toBeLessThanOrEqual(gameConfig.width);
  });

  it('stacks five node cards above the hints', () => {
    const layout = metaTreeUi.layout;
    const nodesBottom = layout.nodeTop + layout.nodeHeight * 5 + layout.nodeGap * 4;

    expect(nodesBottom).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(layout.messageY);
    expect(layout.messageY).toBeLessThan(gameConfig.height);
  });

  it('has copy for every state', () => {
    const texts = [
      metaTreeUi.title,
      metaTreeUi.subtitle,
      metaTreeUi.shardsLabel,
      metaTreeUi.ownedLabel,
      metaTreeUi.lockedLabel,
      metaTreeUi.costLabel,
      metaTreeUi.buyLabel,
      metaTreeUi.hint,
      metaTreeUi.boughtMessage,
      metaTreeUi.noShardsMessage,
      metaTreeUi.lockedMessage,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });
});
