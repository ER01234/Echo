import type { Rarity } from './rarity';
import type { StatModifier, StatModifierSpec } from './stats';
import type { ContentTag } from './tags';

/** Passive upgrades and run-defining mutations (docs/02-game-design.md, section 7). */
export const upgradeKinds = ['passive', 'mutation'] as const;

export type UpgradeKind = (typeof upgradeKinds)[number];

export function isUpgradeKind(value: unknown): value is UpgradeKind {
  return typeof value === 'string' && (upgradeKinds as readonly string[]).includes(value);
}

/**
 * One upgrade offered after a room or sold at the Staging Ground.
 *
 * `modifiers` are authored without a source: `upgradeModifiers()` stamps the
 * upgrade id on them, so `StatBlock.removeModifiersBySource(id)` later removes
 * exactly this upgrade's contribution.
 *
 * Task 2.2 seeds the starter pool below; task 2.6 grows it to the full set of
 * passives and adds tag-driven synergies. Only stats that the simulation
 * already reads are used here (armor and `projectileCount` still do nothing).
 */
export interface UpgradeDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: UpgradeKind;
  readonly rarity: Rarity;
  readonly tags: readonly ContentTag[];
  /** Player-facing one-liner shown on the choice screen. */
  readonly description: string;
  readonly modifiers: readonly StatModifierSpec[];
}

export const upgradeDefinitions = {
  thickHide: {
    id: 'thickHide',
    name: 'Толстая шкура',
    kind: 'passive',
    rarity: 'common',
    tags: ['guard'],
    description: '+20 к максимуму HP',
    modifiers: [{ stat: 'maxHp', kind: 'flat', value: 20 }],
  },
  quickSteps: {
    id: 'quickSteps',
    name: 'Быстрый шаг',
    kind: 'passive',
    rarity: 'common',
    tags: ['guard'],
    description: '+8% к скорости движения',
    modifiers: [{ stat: 'moveSpeed', kind: 'addPct', value: 0.08 }],
  },
  honedEdge: {
    id: 'honedEdge',
    name: 'Заточенный край',
    kind: 'passive',
    rarity: 'common',
    tags: [],
    description: '+10% к урону',
    modifiers: [{ stat: 'damage', kind: 'addPct', value: 0.1 }],
  },
  rapidSpark: {
    id: 'rapidSpark',
    name: 'Частые искры',
    kind: 'passive',
    rarity: 'rare',
    tags: ['lightning'],
    description: '+20% к скорости атаки',
    modifiers: [{ stat: 'attackSpeed', kind: 'addPct', value: 0.2 }],
  },
  wideMagnet: {
    id: 'wideMagnet',
    name: 'Широкий магнит',
    kind: 'passive',
    rarity: 'rare',
    tags: [],
    description: '+40% к радиусу сбора осколков',
    modifiers: [{ stat: 'pickupRadius', kind: 'addPct', value: 0.4 }],
  },
  piercingBolt: {
    id: 'piercingBolt',
    name: 'Пробивной разряд',
    kind: 'passive',
    rarity: 'epic',
    tags: ['lightning'],
    description: 'Снаряды пробивают ещё одного врага',
    modifiers: [{ stat: 'pierce', kind: 'flat', value: 1 }],
  },
  focusedMind: {
    id: 'focusedMind',
    name: 'Собранность',
    kind: 'passive',
    rarity: 'epic',
    tags: [],
    description: '+5% к шансу критического удара',
    modifiers: [{ stat: 'critChance', kind: 'flat', value: 0.05 }],
  },
  luckyStar: {
    id: 'luckyStar',
    name: 'Счастливая звезда',
    kind: 'passive',
    rarity: 'legendary',
    tags: [],
    description: '+0.2 удачи: редкие улучшения выпадают чаще',
    modifiers: [{ stat: 'luck', kind: 'flat', value: 0.2 }],
  },
  sturdyBones: {
    id: 'sturdyBones',
    name: 'Крепкие кости',
    kind: 'passive',
    rarity: 'common',
    tags: ['guard'],
    description: '+15 к максимуму HP',
    modifiers: [{ stat: 'maxHp', kind: 'flat', value: 15 }],
  },
  swiftPaws: {
    id: 'swiftPaws',
    name: 'Лёгкие лапы',
    kind: 'passive',
    rarity: 'common',
    tags: ['guard'],
    description: '+6% к скорости движения',
    modifiers: [{ stat: 'moveSpeed', kind: 'addPct', value: 0.06 }],
  },
  sharpenedEdge: {
    id: 'sharpenedEdge',
    name: 'Острый край',
    kind: 'passive',
    rarity: 'common',
    tags: [],
    description: '+8% к урону',
    modifiers: [{ stat: 'damage', kind: 'addPct', value: 0.08 }],
  },
  sparkFlow: {
    id: 'sparkFlow',
    name: 'Поток искр',
    kind: 'passive',
    rarity: 'common',
    tags: ['lightning'],
    description: '+10% к скорости атаки',
    modifiers: [{ stat: 'attackSpeed', kind: 'addPct', value: 0.1 }],
  },
  emberCore: {
    id: 'emberCore',
    name: 'Тлеющее ядро',
    kind: 'passive',
    rarity: 'rare',
    tags: ['fire'],
    description: '+15% к урону',
    modifiers: [{ stat: 'damage', kind: 'addPct', value: 0.15 }],
  },
  toxicGrip: {
    id: 'toxicGrip',
    name: 'Едкая хватка',
    kind: 'passive',
    rarity: 'rare',
    tags: ['poison'],
    description: '+25% к радиусу сбора осколков',
    modifiers: [{ stat: 'pickupRadius', kind: 'addPct', value: 0.25 }],
  },
  stormFocus: {
    id: 'stormFocus',
    name: 'Грозовой фокус',
    kind: 'passive',
    rarity: 'rare',
    tags: ['lightning'],
    description: '+3% к шансу критического удара',
    modifiers: [{ stat: 'critChance', kind: 'flat', value: 0.03 }],
  },
  ironGuard: {
    id: 'ironGuard',
    name: 'Железный доспех',
    kind: 'passive',
    rarity: 'rare',
    tags: ['guard'],
    description: '+25 к максимуму HP',
    modifiers: [{ stat: 'maxHp', kind: 'flat', value: 25 }],
  },
  greaterPierce: {
    id: 'greaterPierce',
    name: 'Двойное пробитие',
    kind: 'passive',
    rarity: 'epic',
    tags: ['lightning'],
    description: 'Снаряды пробивают ещё одного врага',
    modifiers: [{ stat: 'pierce', kind: 'flat', value: 1 }],
  },
  emberHeart: {
    id: 'emberHeart',
    name: 'Огненное сердце',
    kind: 'passive',
    rarity: 'epic',
    tags: ['fire'],
    description: '+30 к максимуму HP',
    modifiers: [{ stat: 'maxHp', kind: 'flat', value: 30 }],
  },
  summonerBond: {
    id: 'summonerBond',
    name: 'Связь с духами',
    kind: 'passive',
    rarity: 'epic',
    tags: ['summon'],
    description: '+15% к скорости атаки',
    modifiers: [{ stat: 'attackSpeed', kind: 'addPct', value: 0.15 }],
  },
  voidStep: {
    id: 'voidStep',
    name: 'Шаг пустоты',
    kind: 'passive',
    rarity: 'legendary',
    tags: [],
    description: '-25% к перезарядке рывка',
    modifiers: [{ stat: 'dashCooldown', kind: 'addPct', value: -0.25 }],
  },
} as const satisfies Record<string, UpgradeDefinition>;

export type UpgradeId = keyof typeof upgradeDefinitions;

/** Build `StatBlock`-ready modifiers owned by `upgrade`. */
export function upgradeModifiers(upgrade: UpgradeDefinition): StatModifier[] {
  return upgrade.modifiers.map((modifier) => ({ ...modifier, source: upgrade.id }));
}
