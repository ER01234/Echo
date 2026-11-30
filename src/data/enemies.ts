import type { HazardSpec } from './hazards';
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
  | 'stoneGuardian'
  | 'mireSlug'
  | 'spitter'
  | 'mireFrog'
  | 'gnatSwarm'
  | 'rotter'
  | 'mireRoot'
  | 'bogElder'
  | 'spawnEgg'
  | 'mireMother'
  | 'spireKnight'
  | 'spireMage'
  | 'spireDrone'
  | 'spireClone'
  | 'cloneShard'
  | 'spireSpark'
  | 'spireKeeper'
  | 'spireWarden'
  | 'antichronicler';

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
    }
  | {
      /**
       * A stationary egg that hatches into fresh enemies after the telegraph.
       * The egg does not need the player nearby: its wind-up starts on spawn,
       * so the player can either kill it or prepare for the brood.
       */
      readonly kind: 'hatch';
      readonly telegraph: number;
      /** Enemy that climbs out of the egg. */
      readonly spawn: EnemyId;
      readonly count: number;
    };

export type EnemyAttackKind = EnemyAttack['kind'];

/** Actions a boss can choose between inside a phase. */
export const bossActions = ['slam', 'volley', 'summon', 'mirror'] as const;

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
  /** Palette key for the blast and its warning; `danger` when omitted. */
  readonly color?: PaletteColor;
  /** Toxic pool left at the impact point, if the slam is coated in venom. */
  readonly hazard?: HazardSpec;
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
  /** Palette key for the projectiles; `danger` when omitted. */
  readonly color?: PaletteColor;
}

export interface BossSummonSpec {
  readonly telegraph: number;
  readonly summons: readonly {
    readonly kind: EnemyId;
    readonly count: number;
  }[];
}

/**
 * "Mirror" action of the third boss (docs/02 section 9): the Antichronicler
 * copies the player's Echo, or the player's own weapons when the run brought no
 * Echo, and sends a hostile ghost against them.
 */
export interface BossMirrorSpec {
  /** Warning time before the copy appears, seconds. */
  readonly telegraph: number;
  /** How long the copy lives, seconds. */
  readonly lifetime: number;
  /** Damage multiplier applied to the copied weapons. */
  readonly power: number;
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
  readonly mirror?: BossMirrorSpec;
}

export interface BossDefinition {
  /** Player-facing name shown above the boss health bar. */
  readonly title: string;
  readonly phases: readonly BossPhaseDefinition[];
}

/**
 * Enemy definitions for biomes 1 and 2 (docs/02-game-design.md, section 9).
 *
 * `preferredRange` turns a chaser into a skirmisher: the enemy approaches to
 * this distance, backs off when the player is closer and strafes in between.
 * `shieldReduction` reduces damage that arrives from the enemy's facing
 * hemisphere (0..1); area damage and damage-over-time ignore the shield.
 * `deathHazard` leaves a damaging pool where the enemy died.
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
  /** Damaging pool left on death, if the corpse is toxic. */
  readonly deathHazard?: HazardSpec;
  /** Smaller enemies that crawl out of the corpse, e.g. the Spire Clone. */
  readonly deathSpawn?: {
    readonly kind: EnemyId;
    readonly count: number;
  };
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
  /**
   * Biome 2 "Mires" (docs/02-game-design.md, section 9).
   *
   * The swamp kit trades the ruins' armour and speed for attrition: slow body
   * blockers, a poison spitter, a leaping frog, a fast swarm, a walking bomb
   * that leaves a toxic pool and a stationary root turret. The elite and the
   * boss add the first hazards that damage the player over time.
   */
  mireSlug: {
    id: 'mireSlug',
    name: 'Слизень',
    role: 'normal',
    hp: 30,
    speed: 52,
    radius: 15,
    contactDamage: 6,
    color: 'poison',
  },
  spitter: {
    id: 'spitter',
    name: 'Плевок',
    role: 'normal',
    hp: 16,
    speed: 62,
    radius: 11,
    contactDamage: 3,
    color: 'slow',
    preferredRange: 300,
    attack: {
      kind: 'projectile',
      range: 520,
      telegraph: 0.6,
      cooldown: 2.4,
      speed: 240,
      radius: 5,
      damage: 6,
      lifetime: 3,
    },
  },
  mireFrog: {
    id: 'mireFrog',
    name: 'Жаба',
    role: 'normal',
    hp: 22,
    speed: 80,
    radius: 13,
    contactDamage: 5,
    color: 'shard',
    attack: {
      kind: 'charge',
      range: 300,
      telegraph: 0.55,
      cooldown: 2.8,
      speed: 520,
      duration: 0.3,
    },
  },
  gnatSwarm: {
    id: 'gnatSwarm',
    name: 'Комар-рой',
    role: 'normal',
    hp: 4,
    speed: 175,
    radius: 7,
    contactDamage: 2,
    color: 'muted',
  },
  rotter: {
    id: 'rotter',
    name: 'Гнилой',
    role: 'normal',
    hp: 24,
    speed: 70,
    radius: 14,
    contactDamage: 4,
    color: 'danger',
    attack: {
      kind: 'explode',
      range: 90,
      telegraph: 1.1,
      radius: 120,
      damage: 14,
    },
    deathHazard: {
      radius: 90,
      duration: 5,
      tickInterval: 1,
      damage: 4,
      color: 'poison',
    },
  },
  mireRoot: {
    id: 'mireRoot',
    name: 'Корень',
    role: 'normal',
    hp: 44,
    speed: 0,
    radius: 18,
    contactDamage: 6,
    color: 'steel',
    attack: {
      kind: 'projectile',
      range: 640,
      telegraph: 0.9,
      cooldown: 3,
      speed: 200,
      radius: 6,
      damage: 8,
      lifetime: 3.5,
    },
  },
  bogElder: {
    id: 'bogElder',
    name: 'Топяной патриарх',
    role: 'elite',
    hp: 110,
    speed: 40,
    radius: 24,
    contactDamage: 9,
    color: 'resonance',
    attack: {
      kind: 'slam',
      range: 200,
      telegraph: 0.85,
      cooldown: 3.4,
      radius: 150,
      damage: 18,
    },
    deathHazard: {
      radius: 110,
      duration: 6,
      tickInterval: 1,
      damage: 4,
      color: 'poison',
    },
  },
  spawnEgg: {
    id: 'spawnEgg',
    name: 'Икра',
    role: 'normal',
    hp: 10,
    speed: 0,
    radius: 9,
    contactDamage: 0,
    color: 'heal',
    attack: {
      kind: 'hatch',
      telegraph: 2.6,
      spawn: 'gnatSwarm',
      count: 3,
    },
  },
  mireMother: {
    id: 'mireMother',
    name: 'Мать топей',
    role: 'boss',
    hp: 700,
    speed: 36,
    radius: 38,
    contactDamage: 12,
    color: 'poison',
    boss: {
      title: 'МАТЬ ТОПЕЙ',
      phases: [
        {
          threshold: 1,
          speed: 40,
          actionInterval: 2.9,
          actions: ['slam'],
          slam: {
            range: 250,
            telegraph: 0.85,
            radius: 180,
            damage: 16,
            color: 'poison',
            hazard: {
              radius: 150,
              duration: 6,
              tickInterval: 1,
              damage: 4,
              color: 'poison',
            },
          },
        },
        {
          threshold: 0.66,
          speed: 34,
          actionInterval: 2.4,
          actions: ['volley', 'slam'],
          slam: {
            range: 250,
            telegraph: 0.8,
            radius: 180,
            damage: 16,
            color: 'poison',
            hazard: {
              radius: 150,
              duration: 6,
              tickInterval: 1,
              damage: 4,
              color: 'poison',
            },
          },
          volley: {
            count: 10,
            speed: 175,
            radius: 6,
            damage: 7,
            lifetime: 4,
            telegraph: 0.75,
            color: 'poison',
          },
        },
        {
          threshold: 0.33,
          speed: 50,
          actionInterval: 2,
          actions: ['summon', 'volley', 'slam'],
          slam: {
            range: 250,
            telegraph: 0.7,
            radius: 190,
            damage: 20,
            color: 'poison',
            hazard: {
              radius: 160,
              duration: 6,
              tickInterval: 1,
              damage: 5,
              color: 'poison',
            },
          },
          volley: {
            count: 14,
            speed: 210,
            radius: 6,
            damage: 8,
            lifetime: 4,
            telegraph: 0.65,
            color: 'poison',
          },
          summon: {
            telegraph: 1,
            summons: [{ kind: 'spawnEgg', count: 3 }],
          },
        },
      ],
    },
  },
  /**
   * Biome 3 "Spire" (docs/02-game-design.md, section 9): fast, technical
   * enemies built around shields, teleports and mirror images.
   */
  spireKnight: {
    id: 'spireKnight',
    name: 'Рыцарь',
    role: 'normal',
    hp: 70,
    speed: 70,
    radius: 15,
    contactDamage: 9,
    color: 'steel',
    shieldReduction: 0.5,
    attack: {
      kind: 'charge',
      range: 280,
      telegraph: 0.6,
      cooldown: 3,
      speed: 430,
      duration: 0.35,
    },
  },
  spireMage: {
    id: 'spireMage',
    name: 'Маг',
    role: 'normal',
    hp: 24,
    speed: 55,
    radius: 12,
    contactDamage: 5,
    color: 'resonance',
    preferredRange: 340,
    attack: {
      kind: 'projectile',
      range: 560,
      telegraph: 0.7,
      cooldown: 2.6,
      speed: 250,
      radius: 6,
      damage: 8,
      lifetime: 3.2,
    },
  },
  spireDrone: {
    id: 'spireDrone',
    name: 'Дрон',
    role: 'normal',
    hp: 18,
    speed: 130,
    radius: 10,
    contactDamage: 4,
    color: 'echo',
    preferredRange: 220,
    attack: {
      kind: 'projectile',
      range: 460,
      telegraph: 0.45,
      cooldown: 1.8,
      speed: 300,
      radius: 4,
      damage: 5,
      lifetime: 2.5,
    },
  },
  spireClone: {
    id: 'spireClone',
    name: 'Клон',
    role: 'normal',
    hp: 34,
    speed: 95,
    radius: 13,
    contactDamage: 7,
    color: 'slow',
    attack: {
      kind: 'blink',
      range: 380,
      telegraph: 0.55,
      cooldown: 3,
      distance: 70,
    },
    deathSpawn: { kind: 'cloneShard', count: 2 },
  },
  cloneShard: {
    id: 'cloneShard',
    name: 'Осколок клона',
    role: 'normal',
    hp: 12,
    speed: 120,
    radius: 8,
    contactDamage: 3,
    color: 'muted',
  },
  spireSpark: {
    id: 'spireSpark',
    name: 'Искра',
    role: 'normal',
    hp: 14,
    speed: 150,
    radius: 9,
    contactDamage: 5,
    color: 'shock',
    attack: {
      kind: 'explode',
      range: 80,
      telegraph: 0.8,
      radius: 100,
      damage: 18,
    },
  },
  spireKeeper: {
    id: 'spireKeeper',
    name: 'Хранитель',
    role: 'normal',
    hp: 70,
    speed: 0,
    radius: 20,
    contactDamage: 8,
    color: 'shard',
    attack: {
      kind: 'slam',
      range: 220,
      telegraph: 0.9,
      cooldown: 3.2,
      radius: 140,
      damage: 16,
    },
  },
  spireWarden: {
    id: 'spireWarden',
    name: 'Часовой Шпиля',
    role: 'elite',
    hp: 140,
    speed: 42,
    radius: 24,
    contactDamage: 12,
    color: 'danger',
    attack: {
      kind: 'slam',
      range: 210,
      telegraph: 0.8,
      cooldown: 3,
      radius: 150,
      damage: 18,
    },
  },
  antichronicler: {
    id: 'antichronicler',
    name: 'Антихроникёр',
    role: 'boss',
    hp: 1050,
    speed: 42,
    radius: 40,
    contactDamage: 16,
    color: 'resonance',
    boss: {
      title: 'АНТИХРОНИКЁР',
      phases: [
        {
          threshold: 1,
          speed: 46,
          actionInterval: 2.8,
          actions: ['slam'],
          slam: {
            range: 260,
            telegraph: 0.8,
            radius: 190,
            damage: 20,
            color: 'resonance',
          },
        },
        {
          threshold: 0.66,
          speed: 40,
          actionInterval: 2.3,
          actions: ['volley', 'mirror', 'slam'],
          slam: {
            range: 260,
            telegraph: 0.75,
            radius: 190,
            damage: 20,
            color: 'resonance',
          },
          volley: {
            count: 12,
            speed: 200,
            radius: 6,
            damage: 8,
            lifetime: 4,
            telegraph: 0.7,
            color: 'resonance',
          },
          mirror: {
            telegraph: 1,
            lifetime: 9,
            power: 0.75,
          },
        },
        {
          threshold: 0.33,
          speed: 56,
          actionInterval: 1.9,
          actions: ['mirror', 'volley', 'slam'],
          slam: {
            range: 260,
            telegraph: 0.65,
            radius: 200,
            damage: 22,
            color: 'resonance',
          },
          volley: {
            count: 16,
            speed: 230,
            radius: 6,
            damage: 9,
            lifetime: 4,
            telegraph: 0.6,
            color: 'resonance',
          },
          mirror: {
            telegraph: 0.9,
            lifetime: 11,
            power: 1,
          },
        },
      ],
    },
  },
} as const satisfies Record<EnemyId, EnemyDefinition>;

/** True for the three biome bosses; used by save progress and the hub. */
export function isBossId(value: unknown): value is EnemyId {
  return (
    typeof value === 'string' &&
    Object.hasOwn(enemyDefinitions, value) &&
    enemyDefinitions[value as EnemyId].role === 'boss'
  );
}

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
