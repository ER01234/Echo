import type { SfxId } from '../data/sfx';
import type { WorldEvent } from '../sim/events';

/**
 * Map one simulation event to the effect that should play (task 5.1).
 *
 * The mapping lives in the audio layer, not in the simulation: `src/sim/` only
 * knows that a boss died, while the mixer decides whether that is the long
 * `bossDeath` rumble or a quiet click. Keeping the table here also makes it
 * testable without a canvas.
 */
export function soundForWorldEvent(event: WorldEvent): SfxId {
  switch (event.type) {
    case 'shot':
      return 'shot';
    case 'hit':
      return 'hit';
    case 'pickup':
      return 'pickup';
    case 'kill':
      if (event.role === 'boss') {
        return 'bossDeath';
      }

      return event.role === 'elite' ? 'eliteDeath' : 'enemyDeath';
    case 'playerHurt':
      return 'playerHurt';
    case 'playerDeath':
      return 'playerDeath';
    case 'revive':
      return 'revive';
    case 'bossPhase':
      return 'bossPhase';
    case 'ability':
      return 'ability';
  }
}
