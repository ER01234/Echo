import { describe, expect, it } from 'vitest';
import { abilityDefinitions } from '../../src/data/abilities';
import { effectsConfig, formatDamageNumber, planWorldEvent } from '../../src/data/effects';
import type { WorldEvent } from '../../src/sim/events';

function event<T extends WorldEvent>(value: T): T {
  return value;
}

describe('formatDamageNumber', () => {
  it('rounds to whole numbers and never shows zero', () => {
    expect(formatDamageNumber(3.4)).toBe('3');
    expect(formatDamageNumber(3.6)).toBe('4');
    expect(formatDamageNumber(0.5)).toBe('1');
    expect(formatDamageNumber(0.4)).toBe('');
    expect(formatDamageNumber(0)).toBe('');
  });

  it('rejects garbage amounts', () => {
    expect(formatDamageNumber(Number.NaN)).toBe('');
    expect(formatDamageNumber(Number.POSITIVE_INFINITY)).toBe('');
    expect(formatDamageNumber(-5)).toBe('');
  });
});

describe('planWorldEvent', () => {
  it('sparks a hit and shows its damage number', () => {
    const plan = planWorldEvent(event({ type: 'hit', x: 1, y: 2, amount: 7, showNumber: true }));

    expect(plan.particles).toMatchObject({ count: 4, color: 'shock' });
    expect(plan.shake).toBeNull();
    expect(plan.damageNumber).toEqual({ amount: 7, big: false, color: 'text' });
  });

  it('keeps the spark but drops the number for status ticks', () => {
    const plan = planWorldEvent(event({ type: 'hit', x: 1, y: 2, amount: 2, showNumber: false }));

    expect(plan.particles).not.toBeNull();
    expect(plan.damageNumber).toBeNull();
  });

  it('drops numbers for tiny damage', () => {
    const plan = planWorldEvent(event({ type: 'hit', x: 0, y: 0, amount: 0.2, showNumber: true }));

    expect(plan.damageNumber).toBeNull();
  });

  it('scales the kill effect by enemy role', () => {
    const normal = planWorldEvent(
      event({ type: 'kill', role: 'normal', x: 0, y: 0, amount: 5, showNumber: true }),
    );
    const elite = planWorldEvent(
      event({ type: 'kill', role: 'elite', x: 0, y: 0, amount: 20, showNumber: true }),
    );
    const boss = planWorldEvent(
      event({ type: 'kill', role: 'boss', x: 0, y: 0, amount: 100, showNumber: true }),
    );

    expect(normal.particles?.count).toBeLessThan(elite.particles?.count ?? 0);
    expect(elite.particles?.count).toBeLessThan(boss.particles?.count ?? 0);
    expect(normal.shake).toBeNull();
    expect(elite.shake).not.toBeNull();
    expect(boss.shake?.intensity).toBeGreaterThan(elite.shake?.intensity ?? 0);
    expect(normal.damageNumber?.big).toBe(false);
    expect(elite.damageNumber?.big).toBe(true);
    expect(boss.damageNumber).toMatchObject({ big: true, color: 'danger' });
  });

  it('does not shake for shots or pickups', () => {
    expect(
      planWorldEvent(event({ type: 'shot', weapon: 'sparkWand', x: 0, y: 0 })).shake,
    ).toBeNull();
    expect(planWorldEvent(event({ type: 'pickup', x: 0, y: 0, value: 1 })).shake).toBeNull();
  });

  it('shakes when the player is hurt and harder on death', () => {
    const hurt = planWorldEvent(event({ type: 'playerHurt', x: 0, y: 0, amount: 5 }));
    const death = planWorldEvent(event({ type: 'playerDeath', x: 0, y: 0 }));

    expect(hurt.shake).toEqual({ durationMs: 120, intensity: 0.006 });
    expect(death.shake?.intensity).toBeGreaterThan(hurt.shake?.intensity ?? 0);
    expect(hurt.particles?.color).toBe('danger');
  });

  it('gives the boss phase, revive and ability their own colours', () => {
    expect(
      planWorldEvent(event({ type: 'bossPhase', x: 0, y: 0, phase: 2 })).particles?.color,
    ).toBe('resonance');
    expect(planWorldEvent(event({ type: 'revive', x: 0, y: 0 })).particles?.color).toBe('heal');
    expect(
      planWorldEvent(event({ type: 'ability', ability: 'flash', x: 0, y: 0 })).particles?.color,
    ).toBe(abilityDefinitions.flash.color);
  });

  it('has no camera shake for an ability or a pickup', () => {
    expect(
      planWorldEvent(event({ type: 'ability', ability: 'pause', x: 0, y: 0 })).shake,
    ).toBeNull();
    expect(planWorldEvent(event({ type: 'pickup', x: 0, y: 0, value: 1 })).particles?.color).toBe(
      'shard',
    );
  });
});

describe('effect budget', () => {
  it('keeps the spawn budget below the pool size', () => {
    expect(effectsConfig.particles.poolSize).toBeGreaterThan(0);
    expect(effectsConfig.particles.maxPerFrame).toBeLessThanOrEqual(
      effectsConfig.particles.poolSize,
    );
    expect(effectsConfig.numbers.maxPerFrame).toBeLessThanOrEqual(effectsConfig.numbers.poolSize);
    expect(effectsConfig.numbers.lifetimeSeconds).toBeGreaterThan(0);
    expect(effectsConfig.shake.minIntervalMs).toBeGreaterThan(0);
  });

  it('describes sane particle bursts for every event kind', () => {
    const events: WorldEvent[] = [
      { type: 'hit', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'kill', role: 'normal', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'kill', role: 'elite', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'kill', role: 'boss', x: 0, y: 0, amount: 1, showNumber: true },
      { type: 'pickup', x: 0, y: 0, value: 1 },
      { type: 'playerHurt', x: 0, y: 0, amount: 1 },
      { type: 'playerDeath', x: 0, y: 0 },
      { type: 'revive', x: 0, y: 0 },
      { type: 'bossPhase', x: 0, y: 0, phase: 2 },
      { type: 'ability', ability: 'pause', x: 0, y: 0 },
    ];

    for (const value of events) {
      const plan = planWorldEvent(value);

      if (plan.particles === null) {
        continue;
      }

      expect(plan.particles.count).toBeGreaterThan(0);
      expect(plan.particles.speedMin).toBeGreaterThan(0);
      expect(plan.particles.speedMax).toBeGreaterThanOrEqual(plan.particles.speedMin);
      expect(plan.particles.lifeSeconds).toBeGreaterThan(0);
      expect(plan.particles.sizeMin).toBeGreaterThan(0);
      expect(plan.particles.sizeMax).toBeGreaterThanOrEqual(plan.particles.sizeMin);
    }
  });
});
