import { rarityLuckTiers, rarityWeights, rarities } from '../data/rarity';
import type { Rarity } from '../data/rarity';
import { upgradeChoiceConfig } from '../data/upgrade-choice';
import { upgradeModifiers, upgradesOfKind } from '../data/upgrades';
import type { UpgradeDefinition } from '../data/upgrades';
import { hasMutation } from './mutations';
import type { PlayerState } from './player';
import { Rng } from './rng';

/** Keeps upgrade choices independent of combat RNG while staying seed-derived. */
const CHOICE_SEED_STRIDE = 104729;
const CHOICE_SEED_SALT = 0x85ebca6b;
const UINT32 = 0x100000000;

function assertLuck(luck: number): number {
  if (!Number.isFinite(luck)) {
    throw new Error(`Luck must be finite, got ${luck}`);
  }

  // StatBlock already clamps stats to zero, but a negative luck would make the
  // tier multipliers negative; treat it as no luck instead of inverting weights.
  return Math.max(0, luck);
}

/**
 * Rarity weights for a given luck value.
 *
 * `weight = base * (1 + luck * tier * luckWeightPerTier)`, where the tier is 0
 * for common and 3 for legendary. Luck therefore only inflates the better
 * tiers: at luck 0.2 a legendary card is 1.6x as likely as its base weight.
 */
export function rarityWeightsFor(luck: number): Readonly<Record<Rarity, number>> {
  const safeLuck = assertLuck(luck);
  const weights = {} as Record<Rarity, number>;

  for (const rarity of rarities) {
    const tier = rarityLuckTiers[rarity];
    weights[rarity] =
      rarityWeights[rarity] * (1 + safeLuck * upgradeChoiceConfig.luckWeightPerTier * tier);
  }

  return weights;
}

/** Roll one rarity from the luck-adjusted weights. Consumes exactly one value. */
export function rollRarity(rng: Rng, luck = 0): Rarity {
  const weights = rarityWeightsFor(luck);
  let total = 0;

  for (const rarity of rarities) {
    total += weights[rarity];
  }

  let roll = rng.float() * total;

  for (const rarity of rarities) {
    roll -= weights[rarity];

    if (roll < 0) {
      return rarity;
    }
  }

  // Only reachable through float rounding at the very top of the range.
  return rarities[rarities.length - 1];
}

/**
 * Pick `count` distinct upgrades from the pool.
 *
 * Each card first rolls a rarity, then picks uniformly among the remaining
 * upgrades of that rarity. If that rarity is exhausted (small pools, late
 * picks) the card falls back to any remaining upgrade, so the screen is always
 * full while the pool lasts and never repeats an upgrade in one offer.
 */
export function rollUpgradeChoices(
  pool: readonly UpgradeDefinition[],
  count: number,
  luck: number,
  rng: Rng,
): UpgradeDefinition[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Upgrade choice count must be a positive integer, got ${count}`);
  }

  const remaining = [...pool];
  const picked = new Set<string>();
  const choices: UpgradeDefinition[] = [];

  while (choices.length < count && remaining.length > 0) {
    const rarity = rollRarity(rng, luck);
    let candidates = remaining.filter(
      (upgrade) => upgrade.rarity === rarity && !picked.has(upgrade.id),
    );

    if (candidates.length === 0) {
      candidates = remaining.filter((upgrade) => !picked.has(upgrade.id));
    }

    if (candidates.length === 0) {
      break;
    }

    const chosen = rng.pick(candidates);

    picked.add(chosen.id);
    choices.push(chosen);
    remaining.splice(remaining.indexOf(chosen), 1);
  }

  return choices;
}

/**
 * Build the deterministic offer for one room.
 *
 * The choice uses its own RNG derived from the run seed and the room index, so
 * rolling cards never disturbs combat randomness and the same seed always shows
 * the same offer.
 */
export function createUpgradeChoice(
  seed: number,
  roomIndex: number,
  luck: number,
  pool: readonly UpgradeDefinition[] = upgradesOfKind('passive'),
  count: number = upgradeChoiceConfig.cards,
): UpgradeDefinition[] {
  if (!Number.isFinite(seed)) {
    throw new Error(`Upgrade choice seed must be finite, got ${seed}`);
  }

  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Room index must be a non-negative integer, got ${roomIndex}`);
  }

  const rng = new Rng((seed + roomIndex * CHOICE_SEED_STRIDE + CHOICE_SEED_SALT) % UINT32);

  return rollUpgradeChoices(pool, count, luck, rng);
}

/**
 * Apply one upgrade to a live player.
 *
 * Stat changes are read lazily by `StatBlock`, but HP is mirrored on the entity
 * for collisions and the HUD. A max-HP increase also heals by the same amount,
 * so taking a health upgrade never leaves the player at a worse health ratio.
 * The upgrade tags are added to the player's counter for the future resonance.
 */
export function applyUpgrade(player: PlayerState, upgrade: UpgradeDefinition): void {
  const beforeMaxHp = player.stats.get('maxHp');

  player.stats.addModifiers(upgradeModifiers(upgrade));
  player.tags.add(upgrade.tags);
  player.upgrades.push(upgrade.id);

  const afterMaxHp = player.stats.get('maxHp');
  player.entity.maxHp = afterMaxHp;

  // Blood Pact trades normal healing for kills; a max-HP pick still raises the
  // cap and the current HP stays where it is.
  if (!hasMutation(player, 'bloodPact') && afterMaxHp > beforeMaxHp) {
    player.entity.hp = Math.min(afterMaxHp, player.entity.hp + (afterMaxHp - beforeMaxHp));
  } else {
    player.entity.hp = Math.min(player.entity.hp, afterMaxHp);
  }
}
