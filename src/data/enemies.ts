import type { PaletteColor } from './palette';

/**
 * Enemy roles (docs/02-game-design.md, section 9).
 *
 * A biome lists six `normal` enemies, one `elite` type and one `boss`. The
 * elite is a full definition instead of a runtime multiplier so it can carry
 * its own readable attack; the boss gets a separate slot in the biome.
 */
export const enemyRoles = ['normal', 'elite', 'boss'] as const;

export type EnemyRole = (typeof enemyRoles)[number];

export function isEnemyRole(value: unknown): value is EnemyRole {
  return typeof value === 'string' && (enemyRoles as readonly string[]).includes(value);
}

export type EnemyId =
  | 'crawler'
  | 'rat'
  | 'archer'
  | 'shieldbearer'
  | 'bomber'
  | 'ghost'
  | 'ruinWarden'
  | 'stoneGuardian';

/**
 * One telegraphed attack. Every attack has a wind-up during which the enemy
 * stands still; the renderer draws a danger-coloured warning from this data,
 * and the simulation only resolves the effect when the wind-up ends.
 *
 * Timings are deliberately generous (0.55-0.9 s) so a crowd of enemies stays
 * readable at 150 bodies.
 */
export type EnemyAttack =
  | {
      readonly kind: 'projectile';
      /** Maximum distance at which the attack may start, pixels. */
      readonly range: number;
      /** Warning time before the projectile leaves, seconds. */
      readonly telegraph: number;
      /** Seconds before the same enemy may attack again. */
      readonly cooldown: number;
      readonly speed: number;
      readonly radius: number;
      readonly damage: number;
      readonly lifetime: number;
    }
  | {
      readonly kind: 'charge';
      readonly range: number;
      readonly telegraph: number;
      readonly cooldown: number;
      readonly speed: number;
      /** How long the burst lasts, seconds. */
      readonly duration: number;
    }
  | {
      readonly kind: 'explode';
      /** Distance at which the fuse starts, pixels. */
      readonly range: number;
      readonly telegraph: number;
      /** Blast radius, pixels. */
      readonly radius: number;
      readonly damage: number;
    }
  | {
      readonly kind: 'blink';
      readonly range: number;
      readonly telegraph: number;
      readonly cooldown: number;
      /** Distance from the player the ghost lands at, pixels. */
      readonly distance: number;
    }
  | {
      readonly kind: 'slam';
      readonly range: number;
      readonly telegraph: number;
      readonly cooldown: number;
      readonly radius: number;
      readonly damage: number;
    };

export type EnemyAttackKind = EnemyAttack['kind'];

/** Actions a boss can choose between inside a phase. */
export const bossActions = ['slam', 'volley', 'summon'] as const;

export type BossAction = (typeof bossActions)[number];

export function isBossAction(value: unknown): value is BossAction {
  return typeof value === 'string' && (bossActions as readonly string[]).includes(value);
}

export interface BossSlamSpec {
  /** Maximum distance at which the boss starts the slam, pixels. */
  readonly range: number;
  /** Warning time before the ground hit, seconds. */
  readonly telegraph: number;
  /** Damage radius, pixels. */
  readonly radius: number;
  readonly damage: number;
}

export interface BossVolleySpec {
  /** Projectiles in one full circle. */
  readonly count: number;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
  readonly lifetime: number;
  /** Warning time before the ring leaves, seconds. */
  readonly telegraph: number;
}

export interface BossSummonSpec {
  readonly telegraph: number;
  readonly summons: readonly {
    readonly kind: EnemyId;
    readonly count: number;
  }[];
}

/**
 * One boss phase. `threshold` is the highest HP ratio at which this phase is
 * active: phase 1 uses 1, phase 2 uses 0.66, phase 3 uses 0.33. Phases are
 * listed from healthiest to weakest.
 */
export interface BossPhaseDefinition {
  readonly threshold: number;
  readonly speed: number;
  /** Seconds between actions inside this phase. */
  readonly actionInterval: number;
  /** Action cycle; missing attacks are not chosen. */
  readonly actions: readonly BossAction[];
  readonly slam: BossSlamSpec;
  readonly volley?: BossVolleySpec;
  readonly summon?: BossSummonSpec;
}

export interface BossDefinition {
  /** Player-facing name shown above the boss health bar. */
  readonly title: string;
  readonly phases: readonly BossPhaseDefinition[];
}

/**
 * Enemy definitions for biome 1 (docs/02-game-design.md, section 9).
 *
 * `preferredRange` turns a chaser into a skirmisher: the enemy approaches to
 * this distance, backs off when the player is closer and strafes in between.
 * `shieldReduction` reduces damage that arrives from the enemy's facing
 * hemisphere (0..1); area damage and damage-over-time ignore the shield.
 */
export interface EnemyDefinition {
  readonly id: string;
  readonly name: string;
  readonly role: EnemyRole;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  /** Contact damage dealt to the player when the bodies overlap. */
  readonly contactDamage: number;
  /** Palette key for the silhouette and its telegraph. */
  readonly color: PaletteColor;
  /** Preferred distance for ranged movement; omitted for pure chasers. */
  readonly preferredRange?: number;
  /** Frontal damage reduction, 0..1. */
  readonly shieldReduction?: number;
  /** Telegraphed attack; omitted for pure contact enemies. */
  readonly attack?: EnemyAttack;
  /** Three-phase boss script; required when `role` is `boss`. */
  readonly boss?: BossDefinition;
}

export const enemyDefinitions = {
  crawler: {
    id: 'crawler',
    name: 'Ползун',
    role: 'normal',
    hp: 10,
    speed: 90,
    radius: 12,
    contactDamage: 5,
    color: 'steel',
  },
  rat: {
    id: 'rat',
    name: 'Крыса',
    role: 'normal',
    hp: 6,
    speed: 145,
    radius: 9,
    contactDamage: 3,
    color: 'muted',
  },
  archer: {
    id: 'archer',
    name: 'Лучник',
    role: 'normal',
    hp: 14,
    speed: 70,
    radius: 11,
    contactDamage: 3,
    color: 'slow',
    preferredRange: 320,
    attack: {
      kind: 'projectile',
      range: 520,
      telegraph: 0.55,
      cooldown: 2.2,
      speed: 260,
      radius: 5,
      damage: 6,
      lifetime: 3,
    },
  },
  shieldbearer: {
    id: 'shieldbearer',
    name: 'Щитоносец',
    role: 'normal',
    hp: 45,
    speed: 55,
    radius: 16,
    contactDamage: 7,
    color: 'resonance',
    shieldReduction: 0.6,
    attack: {
      kind: 'charge',
      range: 260,
      telegraph: 0.6,
      cooldown: 3.2,
      speed: 420,
      duration: 0.35,
    },
  },
  bomber: {
    id: 'bomber',
    name: 'Бомбер',
    role: 'normal',
    hp: 12,
    speed: 105,
    radius: 13,
    contactDamage: 2,
    color: 'danger',
    attack: {
      kind: 'explode',
      range: 70,
      telegraph: 0.9,
      radius: 110,
      damage: 18,
    },
  },
  ghost: {
    id: 'ghost',
    name: 'Призрак',
    role: 'normal',
    hp: 18,
    speed: 95,
    radius: 13,
    contactDamage: 8,
    color: 'echo',
    attack: {
      kind: 'blink',
      range: 420,
      telegraph: 0.65,
      cooldown: 3.8,
      distance: 60,
    },
  },
  ruinWarden: {
    id: 'ruinWarden',
    name: 'Руинный страж',
    role: 'elite',
    hp: 80,
    speed: 45,
    radius: 22,
    contactDamage: 10,
    color: 'shard',
    attack: {
      kind: 'slam',
      range: 170,
      telegraph: 0.8,
      cooldown: 3.2,
      radius: 130,
      damage: 14,
    },
  },
  stoneGuardian: {
    id: 'stoneGuardian',
    name: 'Каменный страж',
    role: 'boss',
    hp: 600,
    speed: 40,
    radius: 34,
    contactDamage: 12,
    color: 'steel',
    boss: {
      title: 'КАМЕННЫЙ СТРАЖ',
      phases: [
        {
          threshold: 1,
          speed: 45,
          actionInterval: 2.8,
          actions: ['slam'],
          slam: {
            range: 240,
            telegraph: 0.8,
            radius: 170,
            damage: 18,
          },
        },
        {
          threshold: 0.66,
          speed: 35,
          actionInterval: 2.3,
          actions: ['volley', 'slam'],
          slam: {
            range: 240,
            telegraph: 0.75,
            radius: 170,
            damage: 18,
          },
          volley: {
            count: 10,
            speed: 190,
            radius: 6,
            damage: 8,
            lifetime: 4,
            telegraph: 0.7,
          },
        },
        {
          threshold: 0.33,
          speed: 55,
          actionInterval: 1.9,
          actions: ['summon', 'volley', 'slam'],
          slam: {
            range: 240,
            telegraph: 0.65,
            radius: 180,
            damage: 20,
          },
          volley: {
            count: 14,
            speed: 230,
            radius: 6,
            damage: 8,
            lifetime: 4,
            telegraph: 0.6,
          },
          summon: {
            telegraph: 0.9,
            summons: [
              { kind: 'crawler', count: 2 },
              { kind: 'archer', count: 1 },
            ],
          },
        },
      ],
    },
  },
} as const satisfies Record<EnemyId, EnemyDefinition>;

/**
 * Temporary opening ring for task 1.4: proves the enemy pool and the spawn
 * pattern. Task 1.7 replaces it with seeded wave tables.
 */
export const enemyRing = {
  count: 150,
  /** Distance from the arena border, pixels. */
  inset: 24,
} as const;

export type EnemyRing = typeof enemyRing;
