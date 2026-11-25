/**
 * Entity vocabulary shared by the world and the controllers.
 *
 * Kept in its own module so `world.ts` and `player.ts` never import each other
 * just for these types.
 */

/** Combat sides. `Neutral` covers obstacles, pickups and as-yet-assigned bodies. */
export const Team = {
  Player: 0,
  Enemy: 1,
  Neutral: 2,
} as const;

export type Team = (typeof Team)[keyof typeof Team];

/** `'none'` only marks a free pool slot; it is never spawned. */
export type EntityKind = 'none' | 'player' | 'enemy' | 'projectile' | 'pickup' | 'summon' | 'echo';

/** Kinds that can actually enter the world. */
export type SpawnableKind = Exclude<EntityKind, 'none'>;

/**
 * One simulated body.
 *
 * Entities are pooled by `World`: they are allocated once and reused, so
 * render/damage code must not hold references to despawned entities. Gameplay
 * stats (damage, statuses, AI) attach to this later.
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
