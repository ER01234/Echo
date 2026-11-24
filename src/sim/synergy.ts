import type { SynergyDefinition } from '../data/synergies';
import { synergyDefinitions } from '../data/synergies';
import type { ContentTag } from '../data/tags';
import type { PlayerState } from './player';
import type { TriggerAction, TriggerEvent } from './triggers';
import type { World } from './world';

const installedWorlds = new WeakSet<World>();

/** True when the build contains at least one of each required tag. */
export function isSynergyActive(player: PlayerState, synergy: SynergyDefinition): boolean {
  return synergy.tags.every((tag) => player.tags.get(tag) > 0);
}

/** Every currently active synergy; used by the future resonance HUD. */
export function activeSynergies(player: PlayerState): SynergyDefinition[] {
  return Object.values(synergyDefinitions).filter((synergy) => isSynergyActive(player, synergy));
}

function eventOrigin(
  event: TriggerEvent,
  player: PlayerState,
): { readonly x: number; readonly y: number; readonly targetId: number } {
  if (event.type === 'onHit' || event.type === 'onStatus') {
    return { x: event.x, y: event.y, targetId: event.targetId };
  }

  if (event.type === 'onKill') {
    return { x: event.x, y: event.y, targetId: event.enemyId };
  }

  return {
    x: player.entity.x,
    y: player.entity.y,
    targetId: player.entity.id,
  };
}

function buildActions(
  synergy: SynergyDefinition,
  event: TriggerEvent,
  player: PlayerState,
): TriggerAction[] {
  const origin = eventOrigin(event, player);
  const tags: readonly ContentTag[] = event.type === 'onHit' ? event.tags : synergy.tags;
  const effect = synergy.effect;
  const actions: TriggerAction[] = [];

  switch (effect.kind) {
    case 'areaStatus':
      actions.push({
        kind: 'areaStatus',
        x: origin.x,
        y: origin.y,
        radius: effect.radius,
        status: effect.status,
        tags,
      });
      break;
    case 'areaDamage':
      actions.push({
        kind: 'areaDamage',
        x: origin.x,
        y: origin.y,
        radius: effect.radius,
        amount: player.stats.get('damage') * effect.damageMultiplier,
        tags,
      });

      if (effect.status !== undefined) {
        actions.push({
          kind: 'areaStatus',
          x: origin.x,
          y: origin.y,
          radius: effect.radius,
          status: effect.status,
          tags,
        });
      }

      break;
    case 'applyStatus':
      actions.push({
        kind: 'applyStatus',
        targetId: origin.targetId,
        status: effect.status,
        tags,
      });
      break;
    case 'spawnPuddle':
      actions.push({
        kind: 'spawnPuddle',
        x: origin.x,
        y: origin.y,
        radius: effect.radius,
        duration: effect.duration,
        tickInterval: effect.tickInterval,
        status: effect.status,
        tags,
      });
      break;
  }

  return actions;
}

/**
 * Register every tag synergy on a world's trigger bus.
 *
 * Handlers check the player's current tag counts on every event, so picking a
 * new passive or weapon activates a synergy without re-installing anything.
 * Worlds are guarded with a WeakSet because `GameScene.create` can run again
 * after a scene restart while the world itself is new.
 */
export function installSynergies(world: World): void {
  if (installedWorlds.has(world)) {
    return;
  }

  installedWorlds.add(world);

  const synergies: readonly SynergyDefinition[] = Object.values(synergyDefinitions);

  for (const synergy of synergies) {
    world.triggers.subscribe(
      synergy.trigger,
      (event, currentWorld) => {
        const player = currentWorld.player;

        if (player === null || !player.alive || !isSynergyActive(player, synergy)) {
          return [];
        }

        if (synergy.trigger === 'onKill') {
          if (event.type !== 'onKill') {
            return [];
          }

          if (
            synergy.requiredStatus !== undefined &&
            !event.statuses.includes(synergy.requiredStatus)
          ) {
            return [];
          }
        }

        if (synergy.trigger === 'onHit' && event.type !== 'onHit') {
          return [];
        }

        if (synergy.trigger === 'onDash' && event.type !== 'onDash') {
          return [];
        }

        return buildActions(synergy, event, player);
      },
      synergy.sourceTag === undefined ? {} : { tag: synergy.sourceTag },
    );
  }
}
