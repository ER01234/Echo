import { roomConfig } from '../data/room';
import { simConfig } from '../data/sim';
import { updateAbility } from './ability';
import type { BossState } from './boss';
import { updateBoss } from './boss';
import type { EffectState } from './effects';
import { updateEffects } from './effects';
import type { WorldEvent } from './events';
import { pushWorldEvent, takeWorldEvents } from './events';
import type { EchoState } from './echo';
import { updateEcho } from './echo';
import type { EnemyState } from './enemy';
import { updateEnemies, updateEnemyContacts } from './enemy';
import type { EnemyProjectileState } from './enemy-projectile';
import { updateEnemyProjectiles } from './enemy-projectile';
import type { Entity, SpawnableKind } from './entity';
import { Team } from './entity';
import { SpatialGrid } from './grid';
import type { HazardState } from './hazard';
import { updateHazards } from './hazard';
import type { InputState } from './input';
import { noInput } from './input';
import type { MirrorState } from './mirror';
import { updateMirror } from './mirror';
import type { PuddleState } from './puddle';
import { updatePuddles } from './puddle';
import type { ShardState } from './pickup';
import { updateShards } from './pickup';
import type { PlayerState } from './player';
import { updatePlayer } from './player';
import type { ProjectileState } from './projectile';
import { updateProjectiles } from './projectile';
import type { ResonanceState } from './resonance';
import { Rng } from './rng';
import type { RoomState } from './room';
import { updateRoom } from './room';
import { updateStatuses } from './status';
import type { SummonState } from './summon';
import { TriggerSystem } from './triggers';
import type { TriggerEvent } from './triggers';
import { updateWeapons } from './weapon';

export { Team } from './entity';
export type { Entity, EntityKind, SpawnableKind } from './entity';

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
  readonly seed: number;
  readonly rng: Rng;
  readonly grid: SpatialGrid;
  /** Tag-driven event subscriptions owned by this world. */
  readonly triggers = new TriggerSystem();
  readonly arenaWidth: number;
  readonly arenaHeight: number;
  readonly fixedStep: number;
  readonly maxSteps: number;

  /** Pooled bodies; `active` marks live slots. Iteration order is slot order. */
  readonly entities: Entity[];

  /** Player controller attached to this world; `null` until one is created. */
  player: PlayerState | null = null;

  /** Echo ally of the current run; `null` when the player brought none. */
  echo: EchoState | null = null;

  /** Hostile mirror copy summoned by the third boss; invulnerable ghost. */
  mirror: MirrorState | null = null;

  /** Active tag resonance between the player's and the Echo's builds. */
  resonance: ResonanceState | null = null;

  /** Room being played; `null` for bare simulation tests. */
  room: RoomState | null = null;

  /** Active boss, if the current room is a boss arena. */
  boss: BossState | null = null;

  /** Live enemies in spawn order; mirrors active enemy entities. */
  readonly enemies: EnemyState[] = [];

  /** In-flight player projectiles. */
  readonly projectiles: ProjectileState[] = [];

  /** In-flight enemy projectiles; resolve against the player only. */
  readonly enemyProjectiles: EnemyProjectileState[] = [];

  /** Shards dropped by dead enemies; collection arrives in task 1.6. */
  readonly shards: ShardState[] = [];

  /** Poison puddles left by the Thorns weapon. */
  readonly puddles: PuddleState[] = [];

  /** Damaging pools left by enemy deaths and boss attacks. */
  readonly hazards: HazardState[] = [];

  /** Friendly spirits spawned by the Summon weapon. */
  readonly summons: SummonState[] = [];

  /** Short-lived visual effects recorded by the simulation. */
  readonly effects: EffectState[] = [];

  /**
   * Gameplay events for the presentation layer (shots, hits, pickups, deaths).
   *
   * The simulation records primitive data only; `GameScene` drains the queue
   * once per frame and turns it into sounds and effects. Bounded by
   * `maxWorldEvents`, so a crowded tick drops the oldest event instead of
   * growing forever.
   */
  readonly events: WorldEvent[] = [];

  /** Shards collected during this run. */
  shardsCollected = 0;

  /**
   * Speed multiplier applied to hostile bodies and their attack timers.
   *
   * `1` normally; the Chronicker's Pause lowers it for a few seconds. Kept as a
   * public number so `updateEnemies` and `updateBoss` can scale their own step
   * without importing the ability module.
   */
  enemyTimeScale = 1;

  private enemySlowFor = 0;
  private enemySlowFactor = 1;

  /** Seconds left on the hostile time slow; the HUD may show it. */
  get enemySlowRemaining(): number {
    return this.enemySlowFor;
  }

  /**
   * Slow hostile bodies for a while.
   *
   * The strongest slow wins while several overlap, and the longer remaining
   * duration is kept, so casting Pause twice does not stack into a freeze.
   */
  slowEnemies(factor: number, duration: number): void {
    const safeFactor = Number.isFinite(factor) ? Math.max(0.05, Math.min(1, factor)) : 1;
    const safeDuration = Number.isFinite(duration) ? Math.max(0, duration) : 0;

    if (safeDuration <= 0 || safeFactor >= 1) {
      return;
    }

    this.enemySlowFactor = Math.min(this.enemySlowFor > 0 ? this.enemySlowFactor : 1, safeFactor);
    this.enemySlowFor = Math.max(this.enemySlowFor, safeDuration);
  }

  /** Seconds left in the current room; 0 once the timer has expired. */
  get roomTimeLeft(): number {
    const room = this.room;

    if (room !== null) {
      return Math.max(0, room.plan.durationSeconds - room.elapsed);
    }

    return Math.max(0, roomConfig.durationSeconds - this.time);
  }

  /** Completed fixed steps since the world was created. */
  tick = 0;
  /** Simulated time in seconds: exactly `tick * fixedStep`. */
  time = 0;

  private readonly freeSlots: number[] = [];
  private readonly slotOf = new WeakMap<Entity, number>();
  private readonly entitiesById = new Map<number, Entity>();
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
    this.seed = seed >>> 0;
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
    this.entitiesById.set(entity.id, entity);

    return entity;
  }

  /** Look up a live entity by the id stored in the spatial grid. */
  getEntity(id: number): Entity | undefined {
    return this.entitiesById.get(id);
  }

  /** Dispatch a trigger event to every matching subscription. */
  emit(event: TriggerEvent): void {
    this.triggers.emit(this, event);
  }

  /** Queue one presentation event, keeping the queue bounded. */
  recordEvent(event: WorldEvent): void {
    pushWorldEvent(this.events, event);
  }

  /** Take every queued presentation event and clear the queue. */
  takeEvents(): WorldEvent[] {
    return takeWorldEvents(this.events);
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
    this.entitiesById.delete(entity.id);
    this.freeSlots.push(slot);

    return true;
  }

  /**
   * Advance exactly one fixed step.
   *
   * Order matters: controllers set velocities, bodies move, the spatial grid is
   * rebuilt from the new positions, and only then do projectiles resolve hits
   * against that fresh grid.
   */
  step(input: InputState = noInput): void {
    this.tick += 1;
    this.time = this.tick * this.fixedStep;

    const player = this.player;

    if (player !== null) {
      updatePlayer(player, input, this.fixedStep);
    }

    updateAbility(this, input.ability === true);
    // Set after the ability so a Pause cast slows the enemies on the same step.
    this.enemyTimeScale = this.enemySlowFor > 0 ? this.enemySlowFactor : 1;
    updateRoom(this);
    updateStatuses(this);
    updateEnemies(this);
    updateBoss(this);
    updateWeapons(this);
    updateEcho(this);
    updateMirror(this);
    updatePuddles(this);
    updateShards(this);

    this.integrateBodies();
    this.rebuildGrid();
    updateProjectiles(this);
    updateEnemyProjectiles(this);
    updateEnemyContacts(this);
    updateHazards(this);
    updateEffects(this);

    if (this.enemySlowFor > 0) {
      this.enemySlowFor = Math.max(0, this.enemySlowFor - this.fixedStep);

      if (this.enemySlowFor <= 0) {
        this.enemySlowFactor = 1;
      }
    }
  }

  /**
   * Feed real elapsed seconds into the fixed-step accumulator.
   *
   * Returns how many steps ran (0..maxSteps). Excess time beyond the cap is
   * discarded on purpose: the simulation never tries to replay a long freeze.
   */
  advance(realDt: number, input: InputState = noInput): number {
    if (!Number.isFinite(realDt) || realDt <= 0) {
      return 0;
    }

    const maxBuffered = this.fixedStep * this.maxSteps;
    this.accumulatorSeconds = Math.min(this.accumulatorSeconds + realDt, maxBuffered);

    let steps = 0;

    while (this.accumulatorSeconds >= this.fixedStep && steps < this.maxSteps) {
      this.accumulatorSeconds -= this.fixedStep;
      this.step(input);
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
