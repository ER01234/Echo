import { resonanceDefinitions } from '../data/resonance';
import type { ResonanceBonus, ResonanceDefinition } from '../data/resonance';
import type { ContentTag } from '../data/tags';
import type { TagCounts } from './tags';
import { dominantTag } from './tags';

/**
 * Tag Resonance (task 3.5).
 *
 * docs/02 section 6: when the player's and the Echo's dominant tags match, one
 * bonus of that tag activates. This module stays pure and free of World, enemy
 * and status imports so the combat systems can read the bonus values without
 * creating runtime cycles.
 */
export interface ResonanceState {
  readonly tag: ContentTag;
  readonly definition: ResonanceDefinition;
}

/**
 * Activate the resonance for a player build and an Echo snapshot.
 *
 * Ties resolve through `dominantTag`'s fixed tag order, so the same two builds
 * always resonate the same way. No Echo or an untagged build means no
 * resonance.
 */
export function activateResonance(
  playerTags: TagCounts,
  echoTags: TagCounts,
): ResonanceState | null {
  const playerTag = dominantTag(playerTags);
  const echoTag = dominantTag(echoTags);

  if (playerTag === null || playerTag !== echoTag) {
    return null;
  }

  return { tag: playerTag, definition: resonanceDefinitions[playerTag] };
}

function bonusOf(state: ResonanceState | null): ResonanceBonus | null {
  return state === null ? null : state.definition.bonus;
}

/** Damage multiplier against burning enemies; 1 when the resonance is off. */
export function resonanceBurningDamageMultiplier(state: ResonanceState | null): number {
  const bonus = bonusOf(state);

  return bonus !== null && bonus.kind === 'burningDamage' ? bonus.multiplier : 1;
}

/** Extra Poison stacks per application; 0 when the resonance is off. */
export function resonancePoisonExtraStacks(state: ResonanceState | null): number {
  const bonus = bonusOf(state);

  return bonus !== null && bonus.kind === 'poisonStacks' ? bonus.extraStacks : 0;
}

/** Extra Shock chain targets; 0 when the resonance is off. */
export function resonanceShockExtraTargets(state: ResonanceState | null): number {
  const bonus = bonusOf(state);

  return bonus !== null && bonus.kind === 'shockTargets' ? bonus.extraTargets : 0;
}

/** Multiplier on the summon fire interval; below 1 means faster shots. */
export function resonanceSummonFireIntervalMultiplier(state: ResonanceState | null): number {
  const bonus = bonusOf(state);

  return bonus !== null && bonus.kind === 'summonRate' ? bonus.fireIntervalMultiplier : 1;
}

/** Multiplier on contact damage taken; 1 when the resonance is off. */
export function resonanceContactDamageMultiplier(state: ResonanceState | null): number {
  const bonus = bonusOf(state);

  return bonus !== null && bonus.kind === 'contactArmor' ? bonus.damageMultiplier : 1;
}
