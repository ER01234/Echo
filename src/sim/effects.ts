import type { PaletteColor } from '../data/palette';
import type { World } from './world';

/** A short-lived visual-only effect (currently fireball blasts). */
export interface EffectState {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: PaletteColor;
  readonly duration: number;
  remaining: number;
}

export interface SpawnEffectOptions {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: PaletteColor;
  readonly duration: number;
}

/** Keep the effect list bounded; old blasts are dropped rather than growing forever. */
const MAX_EFFECTS = 64;

export function spawnEffect(world: World, options: SpawnEffectOptions): void {
  if (world.effects.length >= MAX_EFFECTS) {
    world.effects.shift();
  }

  world.effects.push({
    x: options.x,
    y: options.y,
    radius: options.radius,
    color: options.color,
    duration: options.duration,
    remaining: options.duration,
  });
}

export function updateEffects(world: World): void {
  for (let index = world.effects.length - 1; index >= 0; index -= 1) {
    const effect = world.effects[index];

    effect.remaining -= world.fixedStep;

    if (effect.remaining <= 0) {
      world.effects.splice(index, 1);
    }
  }
}
