import type { StatusId } from './statuses';
import type { ContentTag } from './tags';

/** Event types a synergy can listen to. Mirrors the sim trigger vocabulary. */
export const synergyTriggers = ['onHit', 'onKill', 'onStatus', 'onDash'] as const;

export type SynergyTrigger = (typeof synergyTriggers)[number];

export type SynergyEffect =
  | {
      readonly kind: 'areaStatus';
      readonly radius: number;
      readonly status: StatusId;
    }
  | {
      readonly kind: 'areaDamage';
      readonly radius: number;
      readonly damageMultiplier: number;
      readonly status?: StatusId;
    }
  | {
      readonly kind: 'applyStatus';
      readonly status: StatusId;
    }
  | {
      readonly kind: 'spawnPuddle';
      readonly radius: number;
      readonly duration: number;
      readonly tickInterval: number;
      readonly status: StatusId;
    };

/**
 * A two-tag synergy from docs/02-game-design.md, section 7.
 *
 * `tags` must both be present in the player's build. The trigger narrows when
 * the effect can fire; `sourceTag` filters weapon hits and `requiredStatus`
 * checks the snapshot of a killed enemy.
 */
export interface SynergyDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly [ContentTag, ContentTag];
  readonly trigger: SynergyTrigger;
  /** On-hit synergies only fire for weapons carrying this tag. */
  readonly sourceTag?: ContentTag;
  /** On-kill synergies only fire when the dead enemy had this status. */
  readonly requiredStatus?: StatusId;
  readonly effect: SynergyEffect;
}

export const synergyDefinitions = {
  toxicFire: {
    id: 'toxicFire',
    name: 'Токсичный пожар',
    description: 'Горящие враги оставляют ядовитое облако',
    tags: ['fire', 'poison'],
    trigger: 'onKill',
    requiredStatus: 'burning',
    effect: { kind: 'areaStatus', radius: 90, status: 'poison' },
  },
  plasmaBurst: {
    id: 'plasmaBurst',
    name: 'Плазменный взрыв',
    description: 'Шокированные враги взрываются огнём',
    tags: ['fire', 'lightning'],
    trigger: 'onKill',
    requiredStatus: 'shock',
    effect: { kind: 'areaDamage', radius: 100, damageMultiplier: 1.2, status: 'burning' },
  },
  fireWave: {
    id: 'fireWave',
    name: 'Огненная волна',
    description: 'Рывок обжигает врагов вокруг',
    tags: ['fire', 'guard'],
    trigger: 'onDash',
    effect: { kind: 'areaDamage', radius: 120, damageMultiplier: 1.5, status: 'burning' },
  },
  arcBlades: {
    id: 'arcBlades',
    name: 'Дуговые клинки',
    description: 'Орбитальные клинки бьют током',
    tags: ['lightning', 'guard'],
    trigger: 'onHit',
    sourceTag: 'guard',
    effect: { kind: 'applyStatus', status: 'shock' },
  },
  flamingSpirit: {
    id: 'flamingSpirit',
    name: 'Пламенный дух',
    description: 'Духи поджигают цели',
    tags: ['fire', 'summon'],
    trigger: 'onHit',
    sourceTag: 'summon',
    effect: { kind: 'applyStatus', status: 'burning' },
  },
  chargedSpirit: {
    id: 'chargedSpirit',
    name: 'Заряженный дух',
    description: 'Удар духа бьёт током по области',
    tags: ['lightning', 'summon'],
    trigger: 'onHit',
    sourceTag: 'summon',
    effect: { kind: 'areaStatus', radius: 100, status: 'shock' },
  },
  toxicSlime: {
    id: 'toxicSlime',
    name: 'Токсичный слизень',
    description: 'Отравленные враги оставляют лужу яда',
    tags: ['poison', 'summon'],
    trigger: 'onKill',
    requiredStatus: 'poison',
    effect: {
      kind: 'spawnPuddle',
      radius: 70,
      duration: 4,
      tickInterval: 0.5,
      status: 'poison',
    },
  },
  venomTrail: {
    id: 'venomTrail',
    name: 'Ядовитый след',
    description: 'Рывок оставляет лужу яда',
    tags: ['poison', 'guard'],
    trigger: 'onDash',
    effect: {
      kind: 'spawnPuddle',
      radius: 70,
      duration: 4,
      tickInterval: 0.5,
      status: 'poison',
    },
  },
  stormGuard: {
    id: 'stormGuard',
    name: 'Грозовой доспех',
    description: 'Рывок бьёт током по области',
    tags: ['lightning', 'guard'],
    trigger: 'onDash',
    effect: { kind: 'areaDamage', radius: 120, damageMultiplier: 1.2, status: 'shock' },
  },
  venomBolt: {
    id: 'venomBolt',
    name: 'Ядовитый разряд',
    description: 'Молнии отравляют поражённых врагов',
    tags: ['lightning', 'poison'],
    trigger: 'onHit',
    sourceTag: 'lightning',
    effect: { kind: 'applyStatus', status: 'poison' },
  },
  chargedMist: {
    id: 'chargedMist',
    name: 'Заряженный туман',
    description: 'Отравленные враги бьют током вокруг себя',
    tags: ['lightning', 'poison'],
    trigger: 'onKill',
    requiredStatus: 'poison',
    effect: { kind: 'areaStatus', radius: 110, status: 'shock' },
  },
  guardianCall: {
    id: 'guardianCall',
    name: 'Зов стража',
    description: 'Духи бьют по области вокруг цели',
    tags: ['guard', 'summon'],
    trigger: 'onHit',
    sourceTag: 'summon',
    effect: { kind: 'areaDamage', radius: 90, damageMultiplier: 1 },
  },
  burningGuard: {
    id: 'burningGuard',
    name: 'Пылающий страж',
    description: 'Удары клинков поджигают врагов',
    tags: ['fire', 'guard'],
    trigger: 'onHit',
    sourceTag: 'guard',
    effect: { kind: 'applyStatus', status: 'burning' },
  },
  toxicSpirit: {
    id: 'toxicSpirit',
    name: 'Токсичный дух',
    description: 'Духи отравляют цели',
    tags: ['poison', 'summon'],
    trigger: 'onHit',
    sourceTag: 'summon',
    effect: { kind: 'applyStatus', status: 'poison' },
  },
  poisonAegis: {
    id: 'poisonAegis',
    name: 'Ядовитая эгида',
    description: 'Орбиты отравляют врагов вокруг',
    tags: ['poison', 'guard'],
    trigger: 'onHit',
    sourceTag: 'guard',
    effect: { kind: 'areaStatus', radius: 90, status: 'poison' },
  },
} as const satisfies Record<string, SynergyDefinition>;

export type SynergyId = keyof typeof synergyDefinitions;

export function isSynergyTrigger(value: unknown): value is SynergyTrigger {
  return typeof value === 'string' && (synergyTriggers as readonly string[]).includes(value);
}
