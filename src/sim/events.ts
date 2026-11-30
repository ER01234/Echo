import type { AbilityId } from '../data/abilities';
import type { EnemyRole } from '../data/enemies';
import type { WeaponId } from '../data/weapons';

/**
 * Short gameplay events for the renderer and the audio mixer (task 5.1).
 *
 * docs/03-tech-architecture.md describes an event queue between the simulation
 * and the presentation: "очередь событий для рендера (взрыв, смерть, пикап),
 * чтобы эффекты и звук не были связаны с логикой". The simulation only records
 * primitive data here; the scene decides what to draw or play, so `src/sim/`
 * keeps no reference to Phaser, Web Audio or the DOM.
 *
 * The queue is bounded: a crowded frame drops the oldest events instead of
 * growing without limit or turning one frame into a thousand sounds.
 */
export const maxWorldEvents = 64;

export type WorldEvent =
  | { readonly type: 'shot'; readonly weapon: WeaponId; readonly x: number; readonly y: number }
  | {
      readonly type: 'hit';
      readonly x: number;
      readonly y: number;
      readonly amount: number;
      /** False for damage-over-time ticks that should not clutter the screen. */
      readonly showNumber: boolean;
    }
  | {
      readonly type: 'kill';
      readonly role: EnemyRole;
      readonly x: number;
      readonly y: number;
      readonly amount: number;
      readonly showNumber: boolean;
    }
  | { readonly type: 'pickup'; readonly x: number; readonly y: number; readonly value: number }
  | {
      readonly type: 'playerHurt';
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | { readonly type: 'playerDeath'; readonly x: number; readonly y: number }
  | { readonly type: 'revive'; readonly x: number; readonly y: number }
  | {
      readonly type: 'bossPhase';
      readonly x: number;
      readonly y: number;
      readonly phase: number;
    }
  | {
      readonly type: 'ability';
      readonly ability: AbilityId;
      readonly x: number;
      readonly y: number;
    };

/** Append an event, dropping the oldest one when the queue is full. */
export function pushWorldEvent(events: WorldEvent[], event: WorldEvent): void {
  if (events.length >= maxWorldEvents) {
    events.shift();
  }

  events.push(event);
}

/** Take every queued event and leave the queue empty. */
export function takeWorldEvents(events: WorldEvent[]): WorldEvent[] {
  return events.splice(0, events.length);
}

/** Count events of one type, for tests of the combat hooks. */
export function countWorldEvents(events: readonly WorldEvent[], type: WorldEvent['type']): number {
  let count = 0;

  for (const event of events) {
    if (event.type === type) {
      count += 1;
    }
  }

  return count;
}
