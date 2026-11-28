import type { PaletteColor } from './palette';
import type { StatusId } from './statuses';
import type { ContentTag } from './tags';

/**
 * Weapon definitions (docs/02-game-design.md, section 7).
 *
 * Five weapons ship from tasks 1.5 and 2.5; task 4.3 adds the last three:
 * Chain Lightning, Fire Trail and Poison Cloud. All numbers are the approved
 * proposal and will be tuned by the balance pass in 5.5.
 */
export const weaponKinds = ['projectile', 'orbit', 'summon', 'chain', 'trail', 'aura'] as const;

export type WeaponKind = (typeof weaponKinds)[number];

export interface ExplosionSpec {
  readonly radius: number;
  /** Damage relative to the projectile's rolled damage. */
  readonly damageMultiplier: number;
  /** Status applied to every survivor in the blast. */
  readonly status?: StatusId;
}

export interface PuddleSpec {
  readonly radius: number;
  readonly duration: number;
  /** Seconds between poison applications to enemies standing in the puddle. */
  readonly tickInterval: number;
  readonly status: StatusId;
}

export interface OrbitSpec {
  readonly count: number;
  /** Distance from the player in pixels. */
  readonly radius: number;
  /** Radians per second. */
  readonly angularSpeed: number;
  readonly bladeRadius: number;
  /** Seconds between damage sweeps. */
  readonly hitInterval: number;
}

export interface SummonSpec {
  readonly count: number;
  /** Preferred distance from the player in pixels. */
  readonly followDistance: number;
  readonly followSpeed: number;
  /** Auto-aim radius around the summon. */
  readonly range: number;
  readonly fireInterval: number;
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileLifetime: number;
}

/** Chain Lightning: one cast zaps a line of nearby enemies. */
export interface ChainSpec {
  /** Maximum distance between two chained targets, pixels. */
  readonly jumpRange: number;
  /** Total enemies hit by one cast, including the first one. */
  readonly maxTargets: number;
  /** Damage multiplier after every jump, 0..1. */
  readonly falloff: number;
}

/** Fire Trail: leaves burning puddles behind the moving player. */
export interface TrailSpec {
  readonly radius: number;
  readonly duration: number;
  /** Seconds between status applications inside a puddle. */
  readonly tickInterval: number;
  readonly status: StatusId;
  /** Seconds between dropped puddles while moving. */
  readonly dropInterval: number;
  /** Minimum distance the player must travel before the next drop, pixels. */
  readonly minStepDistance: number;
}

/** Poison Cloud: a permanent aura that poisons enemies around the player. */
export interface AuraSpec {
  readonly radius: number;
  /** Seconds between status applications. */
  readonly tickInterval: number;
  readonly status: StatusId;
}

interface WeaponBase {
  readonly id: string;
  readonly name: string;
  /** Player-facing one-liner shown on the choice card. */
  readonly description: string;
  /** Combat tag used by synergy and resonance rules. */
  readonly tag: ContentTag;
  /** Palette key for projectiles, orbit blades and summons. */
  readonly color: PaletteColor;
  /** Maximum upgrade level; docs/02 fixes weapon levels at 1-5. */
  readonly maxLevel: number;
  /** Multiplier applied to the player's `damage` stat. */
  readonly damageMultiplier: number;
  /** Auto-aim search radius around the player, pixels. */
  readonly aimRange: number;
  /** Attack cooldown relative to `1 / attackSpeed`. */
  readonly cooldownMultiplier: number;
}

export interface ProjectileWeaponDefinition extends WeaponBase {
  readonly kind: 'projectile';
  readonly projectileSpeed: number;
  readonly projectileRadius: number;
  readonly projectileLifetime: number;
  /** Status applied by a non-lethal hit, if the weapon has one. */
  readonly onHitStatus?: StatusId;
  readonly explosion?: ExplosionSpec;
  readonly puddle?: PuddleSpec;
}

export interface OrbitWeaponDefinition extends WeaponBase {
  readonly kind: 'orbit';
  readonly orbit: OrbitSpec;
}

export interface SummonWeaponDefinition extends WeaponBase {
  readonly kind: 'summon';
  readonly summon: SummonSpec;
}

export interface ChainWeaponDefinition extends WeaponBase {
  readonly kind: 'chain';
  readonly chain: ChainSpec;
}

export interface TrailWeaponDefinition extends WeaponBase {
  readonly kind: 'trail';
  readonly trail: TrailSpec;
}

export interface AuraWeaponDefinition extends WeaponBase {
  readonly kind: 'aura';
  readonly aura: AuraSpec;
}

export type WeaponDefinition =
  | ProjectileWeaponDefinition
  | OrbitWeaponDefinition
  | SummonWeaponDefinition
  | ChainWeaponDefinition
  | TrailWeaponDefinition
  | AuraWeaponDefinition;

export const startingWeaponId = 'sparkWand' as const;

export const weaponDefinitions = {
  sparkWand: {
    id: 'sparkWand',
    name: 'Искровой жезл',
    description: 'Снаряд в ближайшего врага, цепной Шок',
    kind: 'projectile',
    tag: 'lightning',
    color: 'shock',
    maxLevel: 5,
    damageMultiplier: 1,
    aimRange: 760,
    cooldownMultiplier: 1,
    projectileSpeed: 520,
    projectileRadius: 5,
    projectileLifetime: 1.2,
    onHitStatus: 'shock',
  },
  fireball: {
    id: 'fireball',
    name: 'Огненный шар',
    description: 'Медленный снаряд, взрыв по области и Горение',
    kind: 'projectile',
    tag: 'fire',
    color: 'fire',
    maxLevel: 5,
    damageMultiplier: 0.7,
    aimRange: 720,
    cooldownMultiplier: 1.4,
    projectileSpeed: 360,
    projectileRadius: 8,
    projectileLifetime: 1.4,
    explosion: { radius: 80, damageMultiplier: 0.7, status: 'burning' },
  },
  thorns: {
    id: 'thorns',
    name: 'Ядовитые шипы',
    description: 'Бросок, оставляет лужу с Отравлением',
    kind: 'projectile',
    tag: 'poison',
    color: 'poison',
    maxLevel: 5,
    damageMultiplier: 0.8,
    aimRange: 680,
    cooldownMultiplier: 1.2,
    projectileSpeed: 420,
    projectileRadius: 6,
    projectileLifetime: 1,
    onHitStatus: 'poison',
    puddle: { radius: 70, duration: 4, tickInterval: 0.5, status: 'poison' },
  },
  orbitBlades: {
    id: 'orbitBlades',
    name: 'Клинки-орбиты',
    description: 'Два клинка вращаются вокруг Хроникёра',
    kind: 'orbit',
    tag: 'guard',
    color: 'echo',
    maxLevel: 5,
    damageMultiplier: 0.35,
    aimRange: 200,
    cooldownMultiplier: 1,
    orbit: { count: 2, radius: 70, angularSpeed: 3, bladeRadius: 10, hitInterval: 0.3 },
  },
  spiritSummon: {
    id: 'spiritSummon',
    name: 'Дух-призыв',
    description: 'Дух следует за вами и стреляет по врагам',
    kind: 'summon',
    tag: 'summon',
    color: 'echo',
    maxLevel: 5,
    damageMultiplier: 0.5,
    aimRange: 420,
    cooldownMultiplier: 1,
    summon: {
      count: 1,
      followDistance: 60,
      followSpeed: 260,
      range: 420,
      fireInterval: 0.7,
      projectileSpeed: 380,
      projectileRadius: 4,
      projectileLifetime: 1.2,
    },
  },
  chainLightning: {
    id: 'chainLightning',
    name: 'Цепная молния',
    description: 'Разряд прыгает по трём ближайшим врагам',
    kind: 'chain',
    tag: 'lightning',
    color: 'shock',
    maxLevel: 5,
    damageMultiplier: 0.9,
    aimRange: 520,
    cooldownMultiplier: 1.6,
    chain: {
      jumpRange: 190,
      maxTargets: 3,
      falloff: 0.7,
    },
  },
  fireTrail: {
    id: 'fireTrail',
    name: 'Огненная дорожка',
    description: 'Оставляет за собой горящие лужи',
    kind: 'trail',
    tag: 'fire',
    color: 'fire',
    maxLevel: 5,
    damageMultiplier: 0.5,
    aimRange: 80,
    cooldownMultiplier: 1,
    trail: {
      radius: 55,
      duration: 3,
      tickInterval: 0.5,
      status: 'burning',
      dropInterval: 0.4,
      minStepDistance: 20,
    },
  },
  poisonCloud: {
    id: 'poisonCloud',
    name: 'Ядовитое облако',
    description: 'Аура вокруг вас постоянно травит врагов',
    kind: 'aura',
    tag: 'poison',
    color: 'poison',
    maxLevel: 5,
    damageMultiplier: 0.4,
    aimRange: 110,
    cooldownMultiplier: 1,
    aura: {
      radius: 110,
      tickInterval: 0.5,
      status: 'poison',
    },
  },
} as const satisfies Record<string, WeaponDefinition>;

export type WeaponId = keyof typeof weaponDefinitions;

export function isWeaponKind(value: unknown): value is WeaponKind {
  return typeof value === 'string' && (weaponKinds as readonly string[]).includes(value);
}
