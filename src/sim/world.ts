import { simConfig } from '../data/sim';
import { SpatialGrid } from './grid';
import { Rng } from './rng';

/** Combat sides. `Neutral` covers obstacles, pickups and as-yet-assigned bodies. */
export const Team = {
  Player: 0,
  Enemy: 1,
  Neutral: 2,
} as const;

export type Team = (typeof Team)[keyof typeof Team];

/** `'none'` only marks a free pool slot; it is never spawned. */
export type EntityKind = 'none' | 'player' | 'enemy' | 'projectile' | 'pickup';

/** Kinds that can actually enter the world. */
export type SpawnableKind = Exclude<EntityKind, 'none'>;

/**
 * One simulated body.
 *
 * Entities are pooled by {@link World}: they are allocated once and reused, so
 * render/damage code must not hold references to despawned entities. Gameplay
 * stats (damage, statuses, AI) attach to this later; task 1.1 only needs the
 * deterministic skeleton.
 */
export interface Entity {
  id: number;
  kind: EntityKind;
  team: Team;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
}

export interface WorldOptions {
  seed: number;
  arenaWidth?: number;
  arenaHeight?: number;
  maxEntities?: number;
}

export interface SpawnOptions {
  vx?: number;
  vy?: number;
  hp?: number;
  radius?: number;
  team?: Team;
}

function createEntity(): Entity {
  return {
    id: -1,
    kind: 'none',
    team: Team.Neutral,
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hp: 0,
    maxHp: 0,
    radius: 0,
  };
}

function defaultTeam(kind: SpawnableKind): Team {
  if (kind === 'player') {
    return Team.Player;
  }

  if (kind === 'enemy') {
    return Team.Enemy;
  }

  return Team.Neutral;
}

function clampAxis(value: number, radius: number, size: number): number {
  if (radius * 2 >= size) {
    return size / 2;
  }

  return Math.min(size - radius, Math.max(radius, value));
}

/**
 * Deterministic simulation container.
 *
 * Time only advances in fixed steps of `simConfig.fixedStep` (1/60 s), which is
 * what makes the sim reproducible: the frame rate never influences gameplay.
 * {@link advance} converts real frame time into whole steps and deliberately
 * drops the excess when a frame is long, so a hitch slows the game down briefly
 * instead of triggering a catch-up spiral.
 *
 * The spatial grid is rebuilt from active entities on every step, before any
 * queries later in the tick.
 */
export class World {
  readonly rng: Rng;
  readonly grid: SpatialGrid;
  readonly arenaWidth: number;
  readonly arenaHeight: number;
  readonly fixedStep: number;
  readonly maxSteps: number;

  /** Pooled bodies; `active` marks live slots. Iteration order is slot order. */
  readonly entities: Entity[];

  /** Completed fixed steps since the world was created. */
  tick = 0;
  /** Simulated time in seconds: exactly `tick * fixedStep`. */
  time = 0;

  private readonly freeSlots: number[] = [];
  private readonly slotOf = new WeakMap<Entity, number>();
  private nextEntityId = 1;
  private activeEntityCount = 0;
  private accumulatorSeconds = 0;

  constructor(options: WorldOptions) {
    const {
      seed,
      arenaWidth = simConfig.arenaWidth,
      arenaHeight = simConfig.arenaHeight,
      maxEntities = simConfig.maxEntities,
    } = options;

    if (!Number.isInteger(maxEntities) || maxEntities <= 0) {
      throw new Error(`World needs a positive integer maxEntities, got ${maxEntities}`);
    }

    this.rng = new Rng(seed);
    this.arenaWidth = arenaWidth;
    this.arenaHeight = arenaHeight;
    this.fixedStep = simConfig.fixedStep;
    this.maxSteps = simConfig.maxStepsPerFrame;
    this.grid = new SpatialGrid(arenaWidth, arenaHeight, simConfig.gridCellSize);
    this.entities = Array.from({ length: maxEntities }, () => createEntity());

    // Descending order so `pop()` hands out slot 0 first: spawn order matches
    // entity array order until the first despawn, which keeps rendering stable.
    for (let slot = maxEntities - 1; slot >= 0; slot -= 1) {
      this.freeSlots.push(slot);
      this.slotOf.set(this.entities[slot], slot);
    }
  }

  /** Number of live entities, excluding pooled inactive slots. */
  get activeCount(): number {
    return this.activeEntityCount;
  }

  /** Fraction of a fixed step already buffered for the next {@link advance}. */
  get accumulator(): number {
    return this.accumulatorSeconds;
  }

  /** Pool capacity. */
  get capacity(): number {
    return this.entities.length;
  }

  /**
   * Spawn one body from the pool. Returns `null` when the pool is exhausted, so
   * callers must handle a full arena instead of silently overwriting entities.
   */
  spawn(kind: SpawnableKind, x: number, y: number, options: SpawnOptions = {}): Entity | null {
    const slot = this.freeSlots.pop();

    if (slot === undefined) {
      return null;
    }

    const radius = Math.max(0, options.radius ?? simConfig.defaultEntityRadius);
    const hp = options.hp ?? 1;
    const entity = this.entities[slot];

    entity.id = this.nextEntityId;
    entity.kind = kind;
    entity.team = options.team ?? defaultTeam(kind);
    entity.active = true;
    entity.x = clampAxis(x, radius, this.arenaWidth);
    entity.y = clampAxis(y, radius, this.arenaHeight);
    entity.vx = options.vx ?? 0;
    entity.vy = options.vy ?? 0;
    entity.hp = hp;
    entity.maxHp = hp;
    entity.radius = radius;

    this.nextEntityId += 1;
    this.activeEntityCount += 1;

    return entity;
  }

  /** Return a body to the pool. Returns false when it was already inactive. */
  despawn(entity: Entity): boolean {
    if (!entity.active) {
      return false;
    }

    const slot = this.slotOf.get(entity);

    if (slot === undefined) {
      throw new Error(`Entity ${entity.id} does not belong to this world`);
    }

    entity.active = false;
    this.activeEntityCount -= 1;
    this.freeSlots.push(slot);

    return true;
  }

  /** Advance exactly one fixed step: integrate bodies, then rebuild the grid. */
  step(): void {
    this.tick += 1;
    this.time = this.tick * this.fixedStep;

    this.integrateBodies();
    this.rebuildGrid();
  }

  /**
   * Feed real elapsed seconds into the fixed-step accumulator.
   *
   * Returns how many steps ran (0..maxSteps). Excess time beyond the cap is
   * discarded on purpose: the simulation never tries to replay a long freeze.
   */
  advance(realDt: number): number {
    if (!Number.isFinite(realDt) || realDt <= 0) {
      return 0;
    }

    const maxBuffered = this.fixedStep * this.maxSteps;
    this.accumulatorSeconds = Math.min(this.accumulatorSeconds + realDt, maxBuffered);

    let steps = 0;

    while (this.accumulatorSeconds >= this.fixedStep && steps < this.maxSteps) {
      this.accumulatorSeconds -= this.fixedStep;
      this.step();
      steps += 1;
    }

    return steps;
  }

  private integrateBodies(): void {
    const dt = this.fixedStep;

    for (const entity of this.entities) {
      if (!entity.active) {
        continue;
      }

      entity.x = clampAxis(entity.x + entity.vx * dt, entity.radius, this.arenaWidth);
      entity.y = clampAxis(entity.y + entity.vy * dt, entity.radius, this.arenaHeight);
    }
  }

  private rebuildGrid(): void {
    this.grid.clear();

    for (const entity of this.entities) {
      if (entity.active) {
        this.grid.insert(entity.id, entity.x, entity.y, entity.radius);
      }
    }
  }
}
