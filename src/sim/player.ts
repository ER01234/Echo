import type { AbilityId } from '../data/abilities';
import { playerConfig, playerStats, reviveConfig } from '../data/player';
import { startingWeaponId } from '../data/weapons';
import { spawnEffect } from './effects';
import type { WeaponId } from '../data/weapons';
import type { Entity } from './entity';
import { Team } from './entity';
import type { InputState } from './input';
import { StatBlock } from './stat-block';
import { TagCounter } from './tags';
import type { EquippedWeapon } from './weapon-state';
import { createWeaponState } from './weapon-state';
import type { World } from './world';

/** Below this a timer counts as elapsed; kills float residue after many steps. */
const TIMER_EPSILON = 1e-9;

export interface PlayerState {
  readonly world: World;
  readonly entity: Entity;
  readonly stats: StatBlock;
  /** Tags contributed by the current build (weapon and picked upgrades). */
  readonly tags: TagCounter;
  /** Up to four equipped weapons, starting with the Spark Wand. */
  readonly weapons: EquippedWeapon[];
  /** Signature ability bound to `Q` / right mouse. */
  readonly abilityId: AbilityId;
  /** Picked passive upgrade ids in pick order; feeds the Echo snapshot. */
  readonly upgrades: string[];
  /** Projectile attacks fired this room; drives the Echo Strike mutation. */
  attackCount: number;
  /** Second Wind charges left; each one turns a lethal hit into a revive. */
  revives: number;
  alive: boolean;
  /** Seconds before the signature ability may be used again. */
  abilityCooldownFor: number;
  /** Damage the Bastion shield still absorbs; zero when it is down. */
  shieldHp: number;
  /** Seconds until the shield expires; zero when it is down. */
  shieldFor: number;
  /** Seconds of invulnerability left. */
  invulnerableFor: number;
  /** Seconds until the dash is ready again. */
  dashCooldownFor: number;
  /** Seconds of the dash burst left; 0 when not dashing. */
  dashTimeLeft: number;
  /** Normalised last non-zero movement direction, used by dash while idle. */
  facingX: number;
  facingY: number;
  /** Normalised direction of the current dash. */
  dashX: number;
  dashY: number;
}

export interface CreatePlayerOptions {
  x?: number;
  y?: number;
  stats?: StatBlock;
  /** Existing counter to extend; a fresh empty counter is used by default. */
  tags?: TagCounter;
  /** Starting loadout; the Spark Wand is used when omitted. */
  weapons?: readonly WeaponId[];
  /** Upgrades already picked, carried across room restarts. */
  upgrades?: readonly string[];
  /** Signature ability; the Chronicker's Pause is used when omitted. */
  abilityId?: AbilityId;
  /** Second Wind charges for this run; none by default. */
  revives?: number;
}

interface MoveIntent {
  dirX: number;
  dirY: number;
  hasInput: boolean;
}

function clampMoveComponent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(-1, Math.min(1, value));
}

function decay(timer: number, dt: number): number {
  const next = timer - dt;

  return next <= TIMER_EPSILON ? 0 : next;
}

function readIntent(input: InputState): MoveIntent {
  const moveX = clampMoveComponent(input.moveX);
  const moveY = clampMoveComponent(input.moveY);
  const length = Math.hypot(moveX, moveY);

  if (length === 0) {
    return { dirX: 0, dirY: 0, hasInput: false };
  }

  return { dirX: moveX / length, dirY: moveY / length, hasInput: true };
}

/**
 * Create the player body at the arena centre (or at the requested point).
 *
 * Returns `null` when the entity pool is full. Only one player can exist per
 * world: a second call throws instead of silently orphaning the first one.
 */
export function createPlayer(world: World, options: CreatePlayerOptions = {}): PlayerState | null {
  if (world.player !== null) {
    throw new Error('World already has a player');
  }

  const stats = options.stats ?? new StatBlock(playerStats);
  const maxHp = stats.get('maxHp');
  const entity = world.spawn(
    'player',
    options.x ?? world.arenaWidth / 2,
    options.y ?? world.arenaHeight / 2,
    { team: Team.Player, hp: maxHp, radius: playerConfig.radius },
  );

  if (entity === null) {
    return null;
  }

  const player: PlayerState = {
    world,
    entity,
    stats,
    tags: options.tags ?? new TagCounter(),
    weapons: (options.weapons ?? [startingWeaponId]).map(createWeaponState),
    abilityId: options.abilityId ?? 'pause',
    upgrades: [...(options.upgrades ?? [])],
    attackCount: 0,
    revives: Math.max(0, Math.floor(options.revives ?? 0)),
    alive: true,
    abilityCooldownFor: 0,
    shieldHp: 0,
    shieldFor: 0,
    invulnerableFor: 0,
    dashCooldownFor: 0,
    dashTimeLeft: 0,
    facingX: 1,
    facingY: 0,
    dashX: 0,
    dashY: 0,
  };

  world.player = player;

  return player;
}

/** True while the dash or its follow-up invulnerability window is active. */
export function isPlayerInvulnerable(player: PlayerState): boolean {
  return player.invulnerableFor > 0;
}

/** True while the Bastion shield can still absorb a hit. */
export function isPlayerShielded(player: PlayerState): boolean {
  return player.shieldFor > 0 && player.shieldHp > 0;
}

/** True while the dash burst is moving the player. */
export function isPlayerDashing(player: PlayerState): boolean {
  return player.dashTimeLeft > 0;
}

/**
 * Advance the player by one fixed step.
 *
 * Movement intent is normalised, so diagonals are not faster. A dash request is
 * honoured only when the cooldown is over; the dash locks velocity for its
 * duration and grants invulnerability. Dead players keep zero velocity.
 */
export function updatePlayer(player: PlayerState, input: InputState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    return;
  }

  const { entity } = player;

  if (!player.alive) {
    entity.vx = 0;
    entity.vy = 0;
    return;
  }

  player.invulnerableFor = decay(player.invulnerableFor, dt);
  player.dashCooldownFor = decay(player.dashCooldownFor, dt);
  player.abilityCooldownFor = decay(player.abilityCooldownFor, dt);

  if (player.shieldFor > 0) {
    player.shieldFor = decay(player.shieldFor, dt);

    if (player.shieldFor <= 0) {
      player.shieldHp = 0;
    }
  }

  const intent = readIntent(input);

  if (intent.hasInput) {
    player.facingX = intent.dirX;
    player.facingY = intent.dirY;
  }

  if (player.dashTimeLeft > 0) {
    player.dashTimeLeft = decay(player.dashTimeLeft, dt);

    if (player.dashTimeLeft > 0) {
      entity.vx = player.dashX * playerConfig.dashSpeed;
      entity.vy = player.dashY * playerConfig.dashSpeed;
      return;
    }
  }

  if (input.dash && player.dashCooldownFor <= 0) {
    const dirX = intent.hasInput ? intent.dirX : player.facingX;
    const dirY = intent.hasInput ? intent.dirY : player.facingY;

    player.dashTimeLeft = playerConfig.dashDuration;
    player.dashCooldownFor = player.stats.get('dashCooldown');
    player.invulnerableFor = Math.max(player.invulnerableFor, playerConfig.invulnerableTime);
    player.dashX = dirX;
    player.dashY = dirY;
    entity.vx = dirX * playerConfig.dashSpeed;
    entity.vy = dirY * playerConfig.dashSpeed;
    player.world.emit({
      type: 'onDash',
      playerId: entity.id,
      dirX,
      dirY,
      // A dash itself has no elemental identity; handlers read build tags from
      // `world.player.tags` when they need them.
      tags: [],
    });
    return;
  }

  const speed = player.stats.get('moveSpeed');
  entity.vx = intent.dirX * speed;
  entity.vy = intent.dirY * speed;
}

/**
 * Restore HP without touching invulnerability.
 *
 * Used by mutation effects (Blood Pact, Vampirism). Returns the amount actually
 * restored; dead, missing or non-finite values heal nothing.
 */
export function healPlayer(player: PlayerState, amount: number): number {
  if (!player.alive || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  const before = player.entity.hp;
  const after = Math.min(player.entity.maxHp, before + amount);

  player.entity.hp = after;

  return after - before;
}

/**
 * Apply damage to the player.
 *
 * Returns the damage actually taken: `0` while invulnerable or already dead,
 * and the clamped remainder when the hit is lethal. Death despawns the body and
 * leaves `player.alive` false for the renderer to react to.
 */
export function damagePlayer(player: PlayerState, amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`damagePlayer needs a finite non-negative amount, got ${amount}`);
  }

  if (!player.alive || player.invulnerableFor > 0) {
    return 0;
  }

  let remaining = amount;

  if (player.shieldFor > 0 && player.shieldHp > 0) {
    const absorbed = Math.min(player.shieldHp, remaining);

    player.shieldHp -= absorbed;
    remaining -= absorbed;

    if (player.shieldHp <= 0) {
      player.shieldHp = 0;
      player.shieldFor = 0;
    }

    if (remaining <= 0) {
      return 0;
    }
  }

  const before = player.entity.hp;
  const after = Math.max(0, before - remaining);

  player.entity.hp = after;

  if (after === 0) {
    if (before > 0 && player.revives > 0) {
      player.world.recordEvent({
        type: 'revive',
        x: player.entity.x,
        y: player.entity.y,
      });
      revivePlayer(player);

      return before;
    }

    player.world.recordEvent({
      type: 'playerDeath',
      x: player.entity.x,
      y: player.entity.y,
    });
    killPlayer(player);

    return before - after;
  }

  if (before > after) {
    player.world.recordEvent({
      type: 'playerHurt',
      x: player.entity.x,
      y: player.entity.y,
      amount: before - after,
    });
  }

  return before - after;
}

/**
 * Spend one Second Wind charge instead of dying.
 *
 * The body stays in the world, the player comes back at a share of max HP and
 * gets a short invulnerability period. The visual ring is a simulation effect,
 * so the renderer needs no special case.
 */
function revivePlayer(player: PlayerState): void {
  player.revives -= 1;
  player.entity.hp = Math.max(1, Math.ceil(player.entity.maxHp * reviveConfig.hpFraction));
  player.invulnerableFor = Math.max(player.invulnerableFor, reviveConfig.invulnerability);
  player.entity.vx = 0;
  player.entity.vy = 0;

  spawnEffect(player.world, {
    x: player.entity.x,
    y: player.entity.y,
    radius: reviveConfig.effectRadius,
    color: 'heal',
    duration: reviveConfig.effectDuration,
  });
}

function killPlayer(player: PlayerState): void {
  player.alive = false;
  player.dashTimeLeft = 0;
  player.invulnerableFor = 0;
  player.shieldHp = 0;
  player.shieldFor = 0;
  player.revives = 0;
  player.entity.vx = 0;
  player.entity.vy = 0;
  player.world.despawn(player.entity);
}
