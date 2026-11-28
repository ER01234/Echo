import { playerLimits } from '../data/player';
import { mutationConfig, mutationList } from '../data/mutations';
import type { Rarity } from '../data/rarity';
import type { ContentTag } from '../data/tags';
import { upgradesOfKind } from '../data/upgrades';
import type { UpgradeDefinition } from '../data/upgrades';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponDefinition, WeaponId } from '../data/weapons';
import type { PlayerState } from './player';
import { Rng } from './rng';
import { createUpgradeChoice } from './upgrade';

const WEAPON_SEED_STRIDE = 15485863;
const WEAPON_SEED_SALT = 0x27d4eb2f;
const MUTATION_SEED_STRIDE = 32452843;
const MUTATION_SEED_SALT = 0x165667b1;
const UINT32 = 0x100000000;

export interface UpgradeChoiceCard {
  readonly kind: 'upgrade';
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly ContentTag[];
  readonly rarity: Rarity;
  readonly upgrade: UpgradeDefinition;
}

export interface WeaponChoiceCard {
  readonly kind: 'weapon';
  readonly id: WeaponId;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly ContentTag[];
  readonly weapon: WeaponDefinition;
}

export type ChoiceCard = UpgradeChoiceCard | WeaponChoiceCard;

export function upgradeCard(upgrade: UpgradeDefinition): UpgradeChoiceCard {
  return {
    kind: 'upgrade',
    id: upgrade.id,
    name: upgrade.name,
    description: upgrade.description,
    tags: upgrade.tags,
    rarity: upgrade.rarity,
    upgrade,
  };
}

export function weaponCard(weapon: WeaponDefinition): WeaponChoiceCard {
  return {
    kind: 'weapon',
    id: weapon.id as WeaponId,
    name: weapon.name,
    description: weapon.description,
    tags: [weapon.tag],
    weapon,
  };
}

/**
 * Build the post-room offer.
 *
 * While a weapon slot is free, one of the cards is guaranteed to be an unowned
 * weapon; the rest are ordinary upgrade rolls. Once four weapons are equipped
 * (or every weapon is owned), the whole offer returns to passives only.
 */
export function createRoomChoice(
  seed: number,
  roomIndex: number,
  luck: number,
  player: PlayerState,
  count = 3,
): ChoiceCard[] {
  if (!Number.isFinite(seed)) {
    throw new Error(`Room choice seed must be finite, got ${seed}`);
  }

  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Room index must be a non-negative integer, got ${roomIndex}`);
  }

  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Room choice count must be a positive integer, got ${count}`);
  }

  const unowned = Object.values(weaponDefinitions).filter(
    (weapon) => !player.weapons.some((equipped) => equipped.id === weapon.id),
  );
  const canOfferWeapon = player.weapons.length < playerLimits.maxWeapons && unowned.length > 0;
  const weaponRng = new Rng((seed + roomIndex * WEAPON_SEED_STRIDE + WEAPON_SEED_SALT) % UINT32);
  const weapon = canOfferWeapon ? weaponRng.pick(unowned) : null;
  const upgradeCount = weapon === null ? count : Math.max(0, count - 1);
  const upgrades =
    upgradeCount > 0
      ? createUpgradeChoice(seed, roomIndex, luck, upgradesOfKind('passive'), upgradeCount)
      : [];

  const cards: ChoiceCard[] = upgrades.map(upgradeCard);

  if (weapon !== null) {
    cards.unshift(weaponCard(weapon));
  }

  return cards;
}

/**
 * Roll the three mutation cards offered at the end of a biome.
 *
 * Mutations already owned are excluded, the roll is deterministic per seed and
 * room, and an exhausted pool simply returns fewer cards. `GameScene` shows the
 * screen only while the player is below `mutationConfig.maxPerRun`.
 */
export function createMutationChoice(
  seed: number,
  roomIndex: number,
  player: PlayerState,
  count: number = mutationConfig.cards,
): UpgradeDefinition[] {
  if (!Number.isFinite(seed)) {
    throw new Error(`Mutation choice seed must be finite, got ${seed}`);
  }

  if (!Number.isInteger(roomIndex) || roomIndex < 0) {
    throw new Error(`Mutation room index must be a non-negative integer, got ${roomIndex}`);
  }

  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Mutation choice count must be a positive integer, got ${count}`);
  }

  const owned = new Set(player.upgrades);
  const available = mutationList().filter((mutation) => !owned.has(mutation.id));

  if (available.length === 0) {
    return [];
  }

  const rng = new Rng((seed + roomIndex * MUTATION_SEED_STRIDE + MUTATION_SEED_SALT) % UINT32);

  return rng.shuffle(available).slice(0, Math.min(count, available.length));
}
