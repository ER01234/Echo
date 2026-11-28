import type { HazardSpec } from '../data/hazards';
import { hazardConfig } from '../data/hazards';
import type { PaletteColor } from '../data/palette';
import { damagePlayer } from './player';
import type { World } from './world';

const TIMER_EPSILON = 1e-9;

/**
 * A damaging floor zone owned by an enemy effect.
 *
 * Unlike the weapon puddles (which apply statuses to enemies), hazards resolve
 * against the player: they are the swamp's attrition tool. Hazard data lives in
 * `data/hazards.ts`, so no balance number is hard-coded here.
 */
export interface HazardState {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly tickInterval: number;
  readonly color: PaletteColor;
  /** Seconds left before the pool evaporates. */
  remaining: number;
  /** Seconds until the next damage tick. */
  tickTimer: number;
}

/**
 * Place a hazard in the world.
 *
 * The active cap is a safety net for a room full of Rotters: the oldest pool is
 * dropped instead of growing the list without bound.
 */
export function spawnHazard(world: World, x: number, y: number, spec: HazardSpec): HazardState {
  if (world.hazards.length >= hazardConfig.maxActive) {
    world.hazards.shift();
  }

  const hazard: HazardState = {
    x,
    y,
    radius: spec.radius,
    damage: spec.damage,
    tickInterval: spec.tickInterval,
    color: spec.color,
    remaining: spec.duration,
    tickTimer: spec.tickInterval,
  };

  world.hazards.push(hazard);

  return hazard;
}

/**
 * Age hazards and charge their damage once per tick.
 *
 * The player must be inside the pool radius; every tick is a plain hit, so a
 * pool of `damage: 4` and `tickInterval: 1` costs 4 HP per second of standing
 * in it. Dead players and empty worlds are left untouched, which keeps the
 * death screen and the balance bot stable.
 */
export function updateHazards(world: World): void {
  const player = world.player;
  const dt = world.fixedStep;

  for (let index = world.hazards.length - 1; index >= 0; index -= 1) {
    const hazard = world.hazards[index];

    hazard.remaining -= dt;
    hazard.tickTimer -= dt;

    if (hazard.remaining <= TIMER_EPSILON) {
      world.hazards.splice(index, 1);
      continue;
    }

    if (hazard.tickTimer > TIMER_EPSILON) {
      continue;
    }

    hazard.tickTimer += hazard.tickInterval;

    if (player === null || !player.alive) {
      continue;
    }

    const dx = player.entity.x - hazard.x;
    const dy = player.entity.y - hazard.y;
    const reach = hazard.radius + player.entity.radius;

    if (dx * dx + dy * dy <= reach * reach) {
      damagePlayer(player, hazard.damage);
    }
  }
}
