import type { WorldEvent } from '../sim/events';
import { abilityDefinitions } from './abilities';
import type { PaletteColor } from './palette';

/**
 * Visual effect recipes (task 5.2).
 *
 * The simulation already publishes primitive events (shot, hit, kill, pickup,
 * player hurt, boss phase, ability); this module turns one event into a small
 * plan for the renderer: how many particles to spawn with which colour, whether
 * to shake the camera and which damage number to float. Keeping the decision
 * pure makes it testable in Node and keeps `GameScene` to pool management.
 *
 * All counts, speeds and lifetimes live here; `CombatEffects` only draws them.
 */
export const effectsConfig = {
  particles: {
    /** Hard pool size; the oldest particle is recycled when it is full. */
    poolSize: 192,
    /** Spawn budget for one frame, so a busy tick cannot flood the arena. */
    maxPerFrame: 96,
    /** Velocity decay, fraction of speed lost per second. */
    dragPerSecond: 2.4,
    depth: 9,
  },
  numbers: {
    poolSize: 48,
    maxPerFrame: 16,
    lifetimeSeconds: 0.65,
    risePx: 36,
    fontSize: 12,
    bigFontSize: 17,
    depth: 30,
  },
  shake: {
    /** Two shakes closer than this are merged into the strongest one. */
    minIntervalMs: 90,
  },
} as const;

export interface ParticleBurst {
  readonly count: number;
  readonly speedMin: number;
  readonly speedMax: number;
  readonly lifeSeconds: number;
  readonly sizeMin: number;
  readonly sizeMax: number;
  readonly color: PaletteColor;
}

export interface ShakeSpec {
  readonly durationMs: number;
  readonly intensity: number;
}

export interface DamageNumberSpec {
  readonly amount: number;
  /** Big numbers mark elite and boss kills. */
  readonly big: boolean;
  readonly color: PaletteColor;
}

export interface EffectPlan {
  readonly particles: ParticleBurst | null;
  readonly shake: ShakeSpec | null;
  readonly damageNumber: DamageNumberSpec | null;
}

/** Damage below this is rounded to nothing worth showing. */
const MIN_NUMBER_AMOUNT = 0.5;

function burst(
  count: number,
  speedMin: number,
  speedMax: number,
  lifeSeconds: number,
  sizeMin: number,
  sizeMax: number,
  color: PaletteColor,
): ParticleBurst {
  return { count, speedMin, speedMax, lifeSeconds, sizeMin, sizeMax, color };
}

/** "12" for a 11.6 hit, "" for zero or garbage. */
export function formatDamageNumber(amount: number): string {
  if (!Number.isFinite(amount) || amount < MIN_NUMBER_AMOUNT) {
    return '';
  }

  return String(Math.max(1, Math.round(amount)));
}

function damageNumberFor(
  amount: number,
  showNumber: boolean,
  big: boolean,
  color: PaletteColor,
): DamageNumberSpec | null {
  if (!showNumber || formatDamageNumber(amount).length === 0) {
    return null;
  }

  return { amount, big, color };
}

/**
 * Translate one simulation event into the effects it should trigger.
 *
 * Status damage-over-time arrives with `showNumber: false`, so poison and
 * burning ticks still spark but do not spam floating numbers. Normal kills
 * spark without shaking, elite and boss kills shake harder.
 */
export function planWorldEvent(event: WorldEvent): EffectPlan {
  switch (event.type) {
    case 'shot':
      return { particles: null, shake: null, damageNumber: null };

    case 'hit':
      return {
        particles: burst(4, 60, 150, 0.28, 1, 2.2, 'shock'),
        shake: null,
        damageNumber: damageNumberFor(event.amount, event.showNumber, false, 'text'),
      };

    case 'kill': {
      const big = event.role !== 'normal';
      const color: PaletteColor =
        event.role === 'boss' ? 'danger' : event.role === 'elite' ? 'resonance' : 'steel';
      const particles =
        event.role === 'boss'
          ? burst(28, 120, 340, 0.8, 2, 4, 'danger')
          : event.role === 'elite'
            ? burst(16, 90, 260, 0.6, 1.5, 3, 'resonance')
            : burst(10, 70, 210, 0.45, 1.2, 2.6, 'steel');
      const shake =
        event.role === 'boss'
          ? { durationMs: 420, intensity: 0.02 }
          : event.role === 'elite'
            ? { durationMs: 160, intensity: 0.008 }
            : null;

      return {
        particles,
        shake,
        damageNumber: damageNumberFor(
          event.amount,
          event.showNumber,
          big,
          event.role === 'normal' ? 'text' : color,
        ),
      };
    }

    case 'pickup':
      return {
        particles: burst(3, 30, 90, 0.3, 1, 2, 'shard'),
        shake: null,
        damageNumber: null,
      };

    case 'playerHurt':
      return {
        particles: burst(8, 70, 180, 0.35, 1.5, 2.8, 'danger'),
        shake: { durationMs: 120, intensity: 0.006 },
        damageNumber: null,
      };

    case 'playerDeath':
      return {
        particles: burst(24, 90, 240, 0.5, 1.5, 3, 'danger'),
        shake: { durationMs: 280, intensity: 0.016 },
        damageNumber: null,
      };

    case 'revive':
      return {
        particles: burst(20, 60, 200, 0.55, 1.5, 3, 'heal'),
        shake: null,
        damageNumber: null,
      };

    case 'bossPhase':
      return {
        particles: burst(24, 80, 260, 0.6, 1.5, 3.2, 'resonance'),
        shake: { durationMs: 220, intensity: 0.01 },
        damageNumber: null,
      };

    case 'ability':
      return {
        particles: burst(12, 80, 220, 0.5, 1.5, 2.8, abilityDefinitions[event.ability].color),
        shake: null,
        damageNumber: null,
      };
  }
}
