import { portalDefinitions } from '../data/portals';
import type { PortalDefinition, PortalType } from '../data/portals';
import { hasMutation } from './mutations';
import type { PlayerState } from './player';
import { Rng } from './rng';
import { roomIndexInBiome, runStructure } from './run';
import type { World } from './world';

const PORTAL_SEED_STRIDE = 104729;
const PORTAL_SEED_SALT = 0x85ebca6b;
const UINT32 = 0x100000000;

/**
 * The second portal for a room. Elite is skipped in the last wave room of any
 * biome so a boss arena never receives a bonus elite.
 */
export function availableAlternatives(roomIndex: number): readonly PortalType[] {
  const alternatives: PortalType[] = ['heal', 'shards'];

  if (roomIndexInBiome(roomIndex) < runStructure.bossRoomIndex - 1) {
    alternatives.push('elite');
  }

  return alternatives;
}

/**
 * Roll the two post-room portals.
 *
 * The first is always an upgrade so every wave room still advances the build;
 * the second is a deterministic trade-off. It uses its own RNG stream keyed by
 * the run seed and room index, so a replay sees the same pair.
 */
export function rollPortals(
  seed: number,
  roomIndex: number,
): readonly [PortalDefinition, PortalDefinition] {
  if (!Number.isFinite(seed)) {
    throw new Error(`Portal seed must be finite, got ${seed}`);
  }

  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Portal room index must be a non-negative integer, got ${roomIndex}`);
  }

  const rng = new Rng((seed + roomIndex * PORTAL_SEED_STRIDE + PORTAL_SEED_SALT) % UINT32);
  const alternatives = availableAlternatives(roomIndex).map((type) => portalDefinitions[type]);
  const second = rng.pick(alternatives);

  return [portalDefinitions.upgrade, second];
}

/**
 * Apply the non-upgrade part of a portal reward.
 *
 * Upgrade portals are resolved by the normal one-of-three screen, so this
 * function intentionally does nothing for them. Healing is capped at max HP.
 */
export function applyPortalReward(
  player: PlayerState,
  world: World,
  portal: PortalDefinition,
): void {
  const reward = portal.reward ?? 0;

  switch (portal.type) {
    case 'upgrade':
      return;
    case 'heal':
      if (hasMutation(player, 'bloodPact')) {
        return;
      }

      player.entity.hp = Math.min(player.entity.maxHp, player.entity.hp + reward);
      return;
    case 'shards':
    case 'elite':
      world.shardsCollected += reward;
      return;
  }
}
