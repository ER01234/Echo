import type { Rng } from './rng';
import type { StatBlock } from './stat-block';

export interface DamageRoll {
  /** Final damage before target-side mitigation (armour is a later task). */
  readonly amount: number;
  readonly crit: boolean;
}

/**
 * Roll one hit using the attacker's effective damage stats.
 *
 * `multiplier` is the weapon or skill coefficient (for example a heavy shot at
 * 1.5). Percentages and multipliers from upgrades already live in the
 * `StatBlock`, so the roll itself only adds the critical hit:
 *
 *     amount = damage * multiplier * (crit ? critMult : 1)
 *
 * A critical hit is rolled whenever `critChance > 0`, so the RNG stream stays
 * predictable regardless of the chance. Damage stays fractional: HP is a float
 * and the HUD is responsible for rounding.
 */
export function rollDamage(block: StatBlock, rng: Rng, multiplier = 1): DamageRoll {
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new Error(`rollDamage needs a finite non-negative multiplier, got ${multiplier}`);
  }

  const crit = rng.chance(block.get('critChance'));
  const critMultiplier = crit ? block.get('critMult') : 1;

  return {
    amount: block.get('damage') * multiplier * critMultiplier,
    crit,
  };
}
