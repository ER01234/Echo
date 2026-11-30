import { describe, expect, it } from 'vitest';
import { soundForWorldEvent } from '../../src/audio/sfx-events';
import type { WorldEvent } from '../../src/sim/events';

function event(value: WorldEvent): WorldEvent {
  return value;
}

describe('soundForWorldEvent', () => {
  it('maps shots, hits and pickups', () => {
    expect(soundForWorldEvent(event({ type: 'shot', weapon: 'sparkWand', x: 0, y: 0 }))).toBe(
      'shot',
    );
    expect(
      soundForWorldEvent(event({ type: 'hit', x: 0, y: 0, amount: 3, showNumber: true })),
    ).toBe('hit');
    expect(soundForWorldEvent(event({ type: 'pickup', x: 0, y: 0, value: 1 }))).toBe('pickup');
  });

  it('picks a death sound by enemy role', () => {
    expect(
      soundForWorldEvent(
        event({ type: 'kill', role: 'normal', x: 0, y: 0, amount: 3, showNumber: true }),
      ),
    ).toBe('enemyDeath');
    expect(
      soundForWorldEvent(
        event({ type: 'kill', role: 'elite', x: 0, y: 0, amount: 3, showNumber: true }),
      ),
    ).toBe('eliteDeath');
    expect(
      soundForWorldEvent(
        event({ type: 'kill', role: 'boss', x: 0, y: 0, amount: 3, showNumber: true }),
      ),
    ).toBe('bossDeath');
  });

  it('maps the player, boss and ability events', () => {
    expect(soundForWorldEvent(event({ type: 'playerHurt', x: 0, y: 0, amount: 5 }))).toBe(
      'playerHurt',
    );
    expect(soundForWorldEvent(event({ type: 'playerDeath', x: 0, y: 0 }))).toBe('playerDeath');
    expect(soundForWorldEvent(event({ type: 'revive', x: 0, y: 0 }))).toBe('revive');
    expect(soundForWorldEvent(event({ type: 'bossPhase', x: 0, y: 0, phase: 2 }))).toBe(
      'bossPhase',
    );
    expect(soundForWorldEvent(event({ type: 'ability', ability: 'pause', x: 0, y: 0 }))).toBe(
      'ability',
    );
  });
});
