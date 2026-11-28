import { isMutationId, mutationConfig } from '../data/mutations';
import type { PlayerState } from './player';
import type { TriggerAction } from './triggers';
import type { World } from './world';

/**
 * Signature mutation hooks (task 4.3).
 *
 * Stat mutations are plain `StatBlock` modifiers; the four signature ones need
 * events, so they subscribe to the world trigger bus exactly once per room.
 * Handlers read the player's picked upgrades at event time, which means a
 * mutation picked in a later room starts working without rebuilding the world.
 */

const installedWorlds = new WeakSet<World>();

/** True when the player owns the mutation with this id. */
export function hasMutation(player: PlayerState, id: string): boolean {
  return player.upgrades.includes(id);
}

/** How many mutations the build already has. */
export function mutationCount(player: PlayerState): number {
  return player.upgrades.filter((id) => isMutationId(id)).length;
}

/** Subscribe the mutation handlers to a world. Safe to call more than once. */
export function installMutationHooks(world: World): void {
  if (installedWorlds.has(world)) {
    return;
  }

  installedWorlds.add(world);

  let hitCount = 0;

  world.triggers.subscribe('onKill', (_event, current): readonly TriggerAction[] => {
    const player = current.player;

    if (player === null || !player.alive || !hasMutation(player, 'bloodPact')) {
      return [];
    }

    return [
      {
        kind: 'heal',
        targetId: player.entity.id,
        amount: mutationConfig.bloodPactHeal,
      },
    ];
  });

  world.triggers.subscribe('onDash', (_event, current): readonly TriggerAction[] => {
    const player = current.player;

    if (player === null || !player.alive || !hasMutation(player, 'emberTrail')) {
      return [];
    }

    const puddle = mutationConfig.emberTrailPuddle;

    return [
      {
        kind: 'spawnPuddle',
        x: player.entity.x,
        y: player.entity.y,
        radius: puddle.radius,
        duration: puddle.duration,
        tickInterval: puddle.tickInterval,
        status: puddle.status,
        tags: [],
      },
    ];
  });

  world.triggers.subscribe('onHit', (_event, current): readonly TriggerAction[] => {
    const player = current.player;

    if (player === null || !player.alive || !hasMutation(player, 'vampirism')) {
      return [];
    }

    hitCount += 1;

    if (hitCount % mutationConfig.vampirismEvery !== 0) {
      return [];
    }

    return [
      {
        kind: 'heal',
        targetId: player.entity.id,
        amount: mutationConfig.vampirismHeal,
      },
    ];
  });
}
