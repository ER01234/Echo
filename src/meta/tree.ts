import { isMetaNodeId, metaBranchLabels, metaNodeDefinitions, metaNodes } from '../data/meta-tree';
import type { MetaBranchId, MetaNodeDefinition, MetaNodeId } from '../data/meta-tree';
import { playerLimits } from '../data/player';
import type { SaveData } from '../data/save';
import type { StatModifier } from '../data/stats';
import type { WeaponId } from '../data/weapons';
import { sanitizeSave } from './save';

/**
 * Meta tree rules (task 3.7).
 *
 * Pure on purpose: a purchase is a new save document, not a mutation, and the
 * run bonuses are plain data that `GameScene` and the run-end payout apply.
 * `writeSave` persists the result and sanitizes it again, so this layer only
 * has to keep the rules honest.
 */
export const metaNodeStates = ['owned', 'available', 'locked', 'expensive', 'unknown'] as const;

export type MetaNodeState = (typeof metaNodeStates)[number];

function readMeta(save: SaveData): { shards: number; purchased: readonly string[] } {
  const shards = Number.isFinite(save?.meta?.shards)
    ? Math.max(0, Math.floor(save.meta.shards))
    : 0;
  const purchased = Array.isArray(save?.meta?.purchasedNodes)
    ? save.meta.purchasedNodes.filter((id): id is string => typeof id === 'string')
    : [];

  return { shards, purchased };
}

/**
 * What the player can do with one node right now.
 *
 * `owned` wins over everything, then the branch chain (`locked`), then the
 * shard balance (`expensive`). `unknown` means the id is not part of the tree.
 */
export function nodeState(save: SaveData, id: string): MetaNodeState {
  if (!isMetaNodeId(id)) {
    return 'unknown';
  }

  const { shards, purchased } = readMeta(save);

  if (purchased.includes(id)) {
    return 'owned';
  }

  const requires = metaNodeDefinitions[id].requires;

  if (requires !== null && !purchased.includes(requires)) {
    return 'locked';
  }

  return shards >= metaNodeDefinitions[id].cost ? 'available' : 'expensive';
}

/** The node a branch key would buy next: first tier that is not owned yet. */
export function nextNodeInBranch(save: SaveData, branch: MetaBranchId): MetaNodeDefinition | null {
  const { purchased } = readMeta(save);

  for (const node of metaNodes) {
    if (node.branch !== branch) {
      continue;
    }

    if (!purchased.includes(node.id)) {
      return node;
    }
  }

  return null;
}

/**
 * Price of the cheapest first-tier node.
 *
 * Task 3.9 guarantees a first purchase by topping a first wallet up to this
 * price. The number comes from the tree data, so a price change cannot leave
 * the funnel behind.
 */
export function cheapestFirstNodeCost(): number {
  let cheapest: number | null = null;

  for (const node of metaNodes) {
    if (node.requires !== null) {
      continue;
    }

    if (cheapest === null || node.cost < cheapest) {
      cheapest = node.cost;
    }
  }

  return cheapest ?? 0;
}

/**
 * True when the save owns at least one node this build knows.
 *
 * Unknown ids from an old or hand-edited save do not count: they give no bonus,
 * so they must not disable the first-node guarantee either.
 */
export function hasOwnedNode(save: SaveData): boolean {
  const { purchased } = readMeta(save);

  return purchased.some((id) => isMetaNodeId(id));
}

export interface MetaPurchase {
  /** A fresh, sanitized document; the input is never mutated. */
  readonly save: SaveData;
  readonly bought: boolean;
  /** State of the node after the attempt; `owned` when it succeeded. */
  readonly state: MetaNodeState;
  readonly node: MetaNodeDefinition | null;
  readonly spent: number;
}

/**
 * Buy one node.
 *
 * Refuses unknown ids, already bought nodes, a closed branch and an empty
 * wallet without changing anything. The cost is subtracted from the meta
 * shards and the id is appended to `purchasedNodes`, which the hub and the run
 * already read.
 */
export function buyNode(save: SaveData, id: string): MetaPurchase {
  const clean = sanitizeSave(save);

  if (!isMetaNodeId(id)) {
    return { save: clean, bought: false, state: 'unknown', node: null, spent: 0 };
  }

  const node = metaNodeDefinitions[id];
  const state = nodeState(clean, id);

  if (state !== 'available') {
    return { save: clean, bought: false, state, node, spent: 0 };
  }

  return {
    save: {
      ...clean,
      meta: {
        ...clean.meta,
        shards: clean.meta.shards - node.cost,
        purchasedNodes: [...clean.meta.purchasedNodes, node.id],
      },
    },
    bought: true,
    state: 'owned',
    node,
    spent: node.cost,
  };
}

/** Everything the bought nodes give the next run. */
export interface MetaRunBonuses {
  readonly playerModifiers: readonly StatModifier[];
  readonly echoModifiers: readonly StatModifier[];
  readonly startingWeapons: readonly WeaponId[];
  /** Additive bonus to the Echo power from the snapshot depth. */
  readonly echoPower: number;
  /** Extra lives per run; each one revives the player instead of dying. */
  readonly revives: number;
  /** Extra cards in the normal post-room offer above the base three. */
  readonly extraChoices: number;
  /** Multiplier for the run payout; 1 without a shard node. */
  readonly shardMultiplier: number;
}

/**
 * Aggregate the purchased nodes into run bonuses.
 *
 * Nodes are walked in registry order (not purchase order), so the same set of
 * nodes always produces the same modifier list and starting weapon order. Ids
 * unknown to this build are ignored: an old save cannot break a run. The
 * player keeps the starting Spark Wand, so at most `maxWeapons - 1` weapon
 * nodes are honoured.
 */
export function metaRunBonuses(nodes: readonly string[]): MetaRunBonuses {
  const owned = new Set<MetaNodeId>();

  for (const id of nodes) {
    if (isMetaNodeId(id)) {
      owned.add(id);
    }
  }

  const playerModifiers: StatModifier[] = [];
  const echoModifiers: StatModifier[] = [];
  const startingWeapons: WeaponId[] = [];
  let echoPower = 0;
  let revives = 0;
  let extraChoices = 0;
  let shardPercent = 0;

  for (const node of metaNodes) {
    if (!owned.has(node.id as MetaNodeId)) {
      continue;
    }

    for (const effect of node.effects) {
      switch (effect.kind) {
        case 'stat':
          playerModifiers.push({ ...effect.modifier, source: node.id });
          break;
        case 'echoStat':
          echoModifiers.push({ ...effect.modifier, source: node.id });
          break;
        case 'startingWeapon':
          if (
            startingWeapons.length < playerLimits.maxWeapons - 1 &&
            !startingWeapons.includes(effect.weaponId)
          ) {
            startingWeapons.push(effect.weaponId);
          }
          break;
        case 'echoPower':
          if (Number.isFinite(effect.amount)) {
            echoPower += effect.amount;
          }
          break;
        case 'revive':
          if (Number.isFinite(effect.count)) {
            revives += Math.max(0, Math.floor(effect.count));
          }
          break;
        case 'extraChoice':
          if (Number.isFinite(effect.count)) {
            extraChoices += Math.max(0, Math.floor(effect.count));
          }
          break;
        case 'shardGain':
          if (Number.isFinite(effect.percent)) {
            shardPercent += effect.percent;
          }
          break;
      }
    }
  }

  return {
    playerModifiers,
    echoModifiers,
    startingWeapons,
    echoPower: Math.max(0, echoPower),
    revives: Math.max(0, revives),
    extraChoices: Math.max(0, extraChoices),
    shardMultiplier: Math.max(1, 1 + shardPercent),
  };
}

/** Display order of the four branches, left to right. */
export const metaBranchOrder: readonly MetaBranchId[] = ['survival', 'arsenal', 'echo', 'luck'];

/** Branch title for UI headers; re-exported so scenes do not import data twice. */
export function branchLabel(branch: MetaBranchId): string {
  return metaBranchLabels[branch];
}
