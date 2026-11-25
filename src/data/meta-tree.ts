import type { StatModifierSpec } from './stats';
import type { WeaponId } from './weapons';

/**
 * Meta tree (docs/02-game-design.md, section 8; task 3.7).
 *
 * Four branches of three nodes each are the shipped minimum of the roadmap
 * ("12 nodes now, 20 in task 4.5"). A branch is a chain: every node needs the
 * previous one, so a purchase order is always readable on screen and the player
 * cannot skip straight to the strongest bonus.
 *
 * Effects are declarative. `meta/tree.ts` aggregates them into modifiers for
 * the player and the Echo, starting weapons, and the shard multiplier, so the
 * data file never touches runtime state.
 */
export const metaBranches = ['survival', 'arsenal', 'echo', 'luck'] as const;

export type MetaBranchId = (typeof metaBranches)[number];

export const metaBranchLabels = {
  survival: 'ВЫЖИВАНИЕ',
  arsenal: 'АРСЕНАЛ',
  echo: 'ЭХО',
  luck: 'УДАЧА',
} as const satisfies Record<MetaBranchId, string>;

export type MetaEffect =
  | { readonly kind: 'stat'; readonly modifier: StatModifierSpec }
  | { readonly kind: 'echoStat'; readonly modifier: StatModifierSpec }
  | { readonly kind: 'startingWeapon'; readonly weaponId: WeaponId }
  | { readonly kind: 'echoPower'; readonly amount: number }
  | { readonly kind: 'shardGain'; readonly percent: number };

export interface MetaNodeDefinition {
  readonly id: string;
  readonly branch: MetaBranchId;
  /** 1..3 inside the branch; tier 1 has no prerequisite. */
  readonly tier: number;
  readonly name: string;
  readonly description: string;
  /** Shards spent once, permanently. */
  readonly cost: number;
  /** Node bought before this one; null for the first tier of a branch. */
  readonly requires: MetaNodeId | null;
  readonly effects: readonly MetaEffect[];
}

export const metaNodeIds = [
  'sturdyBones',
  'swiftStep',
  'thickHide',
  'fireStart',
  'orbitStart',
  'whetstone',
  'strongMemory',
  'phantomRhythm',
  'deepMemory',
  'instinct',
  'scavenger',
  'fortune',
] as const;

export type MetaNodeId = (typeof metaNodeIds)[number];

export const metaNodeDefinitions = {
  sturdyBones: {
    id: 'sturdyBones',
    branch: 'survival',
    tier: 1,
    name: 'КРЕПКИЕ КОСТИ',
    description: '+20 К МАКС. HP',
    cost: 30,
    requires: null,
    effects: [{ kind: 'stat', modifier: { stat: 'maxHp', kind: 'flat', value: 20 } }],
  },
  swiftStep: {
    id: 'swiftStep',
    branch: 'survival',
    tier: 2,
    name: 'БЕГ В РУИНАХ',
    description: '+8% К СКОРОСТИ',
    cost: 75,
    requires: 'sturdyBones',
    effects: [{ kind: 'stat', modifier: { stat: 'moveSpeed', kind: 'addPct', value: 0.08 } }],
  },
  thickHide: {
    id: 'thickHide',
    branch: 'survival',
    tier: 3,
    name: 'ТОЛСТАЯ ШКУРА',
    description: '+30 К МАКС. HP',
    cost: 160,
    requires: 'swiftStep',
    effects: [{ kind: 'stat', modifier: { stat: 'maxHp', kind: 'flat', value: 30 } }],
  },
  fireStart: {
    id: 'fireStart',
    branch: 'arsenal',
    tier: 1,
    name: 'ОГНЕННЫЙ СТАРТ',
    description: 'СТАРТ С ОГНЕННЫМ ШАРОМ',
    cost: 35,
    requires: null,
    effects: [{ kind: 'startingWeapon', weaponId: 'fireball' }],
  },
  orbitStart: {
    id: 'orbitStart',
    branch: 'arsenal',
    tier: 2,
    name: 'КЛИНКИ СТРАЖА',
    description: 'СТАРТ С КЛИНКАМИ-ОРБИТАМИ',
    cost: 90,
    requires: 'fireStart',
    effects: [{ kind: 'startingWeapon', weaponId: 'orbitBlades' }],
  },
  whetstone: {
    id: 'whetstone',
    branch: 'arsenal',
    tier: 3,
    name: 'ЗАТОЧКА',
    description: '+12% К УРОНУ',
    cost: 150,
    requires: 'orbitStart',
    effects: [{ kind: 'stat', modifier: { stat: 'damage', kind: 'addPct', value: 0.12 } }],
  },
  strongMemory: {
    id: 'strongMemory',
    branch: 'echo',
    tier: 1,
    name: 'ПАМЯТЬ СИЛЬНЕЕТ',
    description: '+0.1 К СИЛЕ ЭХО',
    cost: 30,
    requires: null,
    effects: [{ kind: 'echoPower', amount: 0.1 }],
  },
  phantomRhythm: {
    id: 'phantomRhythm',
    branch: 'echo',
    tier: 2,
    name: 'ПРИЗРАЧНЫЙ РИТМ',
    description: '+15% К СКОРОСТИ АТАКИ ЭХО',
    cost: 80,
    requires: 'strongMemory',
    effects: [{ kind: 'echoStat', modifier: { stat: 'attackSpeed', kind: 'addPct', value: 0.15 } }],
  },
  deepMemory: {
    id: 'deepMemory',
    branch: 'echo',
    tier: 3,
    name: 'ГЛУБОКАЯ ПАМЯТЬ',
    description: '+0.15 К СИЛЕ ЭХО',
    cost: 160,
    requires: 'phantomRhythm',
    effects: [{ kind: 'echoPower', amount: 0.15 }],
  },
  instinct: {
    id: 'instinct',
    branch: 'luck',
    tier: 1,
    name: 'ЧУТЬЁ',
    description: '+1 К УДАЧЕ',
    cost: 30,
    requires: null,
    effects: [{ kind: 'stat', modifier: { stat: 'luck', kind: 'flat', value: 1 } }],
  },
  scavenger: {
    id: 'scavenger',
    branch: 'luck',
    tier: 2,
    name: 'МАРОДЁР',
    description: '+15% К ОСКОЛКАМ ЗА ЗАБЕГ',
    cost: 80,
    requires: 'instinct',
    effects: [{ kind: 'shardGain', percent: 0.15 }],
  },
  fortune: {
    id: 'fortune',
    branch: 'luck',
    tier: 3,
    name: 'ВЕЗЕНИЕ',
    description: '+2 К УДАЧЕ',
    cost: 150,
    requires: 'scavenger',
    effects: [{ kind: 'stat', modifier: { stat: 'luck', kind: 'flat', value: 2 } }],
  },
} as const satisfies Record<MetaNodeId, MetaNodeDefinition>;

export type MetaTreeDefinition = typeof metaNodeDefinitions;

/** Every node in registry order; the UI and the aggregator both walk it. */
export const metaNodes: readonly MetaNodeDefinition[] = metaNodeIds.map(
  (id) => metaNodeDefinitions[id],
);

export function isMetaNodeId(value: unknown): value is MetaNodeId {
  return typeof value === 'string' && Object.hasOwn(metaNodeDefinitions, value);
}

/** Nodes of one branch, in tier order. */
export function nodesOfBranch(branch: MetaBranchId): readonly MetaNodeDefinition[] {
  return metaNodes.filter((node) => node.branch === branch);
}
