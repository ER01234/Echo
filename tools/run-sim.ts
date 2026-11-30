import { botConfig } from '../src/data/bot';
import { characterBaseStats, defaultCharacterId } from '../src/data/characters';
import { metaNodes } from '../src/data/meta-tree';
import { mutationConfig } from '../src/data/mutations';
import { playerLimits } from '../src/data/player';
import { roomConfig } from '../src/data/room';
import { simConfig } from '../src/data/sim';
import { combatTags } from '../src/data/tags';
import type { ContentTag } from '../src/data/tags';
import { weaponDefinitions } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { metaRunBonuses } from '../src/meta/tree';
import { createMutationChoice, createRoomChoice } from '../src/sim/choice';
import type { ChoiceCard } from '../src/sim/choice';
import { installMutationHooks, mutationCount } from '../src/sim/mutations';
import { applyPortalReward, rollPortals } from '../src/sim/portal';
import { createPlayer } from '../src/sim/player';
import type { PlayerState } from '../src/sim/player';
import { createRoom } from '../src/sim/room';
import {
  biomeIdForRoom,
  biomeIndexForRoom,
  canRest,
  createStagingState,
  isBossRoom,
  restAtStaging,
  roomIndexInBiome,
  runStructure,
} from '../src/sim/run';
import { StatBlock } from '../src/sim/stat-block';
import { installSynergies } from '../src/sim/synergy';
import { TagCounter } from '../src/sim/tags';
import { applyUpgrade } from '../src/sim/upgrade';
import { equipWeapon } from '../src/sim/weapon';
import { World } from '../src/sim/world';
import type { UpgradeDefinition } from '../src/data/upgrades';
import { botInput } from './bot';

/**
 * Full-run balance model (task 5.5).
 *
 * `tools/simulate.ts` measures one wave room with a throwaway build. This module
 * drives the real 12-room structure instead: three biomes, three bosses, the
 * build carried between rooms, portals, the Staging Ground rest and the
 * end-of-biome mutations. It uses the same deterministic simulation and the same
 * `botInput` policy as the browser game, so a seed replays identically.
 *
 * What it deliberately does not model: the Echo ally, the signature ability of
 * other characters, and the meta-tree purchases beyond the run bonuses (which
 * are applied). A run is therefore a lower bound, not a human prediction.
 */

/** A build is the tag the bot prefers on every choice, or no preference. */
export type BotBuild = 'none' | ContentTag;

export const botBuilds: readonly BotBuild[] = ['none', ...combatTags];

/** Weapon a tag-focused run starts with; its tag must match the build. */
export const buildWeapons: Readonly<Record<ContentTag, WeaponId>> = {
  fire: 'fireball',
  poison: 'thorns',
  lightning: 'sparkWand',
  summon: 'spiritSummon',
  guard: 'orbitBlades',
};

export type RunTree = 'none' | 'full';

export interface FullRunOptions {
  readonly build?: BotBuild;
  readonly tree?: RunTree;
  /** Override the boss time cap, seconds; tests use a tiny value. */
  readonly bossMaxSeconds?: number;
}

export interface FullRunResult {
  readonly seed: number;
  readonly build: BotBuild;
  readonly tree: RunTree;
  readonly status: 'won' | 'lost' | 'timeout';
  /** Wave and boss rooms cleared before the run ended. */
  readonly roomsCleared: number;
  /** Global room index the run ended in (0..11). */
  readonly lastRoomIndex: number;
  readonly bossesDefeated: number;
  readonly elapsedSeconds: number;
  readonly hp: number;
  readonly shards: number;
  readonly weapons: number;
  readonly upgrades: number;
}

export interface FullRunSummary {
  readonly runs: number;
  readonly wins: number;
  readonly losses: number;
  readonly timeouts: number;
  readonly winRate: number;
  readonly avgRoomsCleared: number;
  readonly avgSeconds: number;
  readonly avgHp: number;
  readonly avgShards: number;
  readonly avgBosses: number;
  /** Finished runs per biome index; a win counts in none of them. */
  readonly deathsByBiome: readonly number[];
}

/** Starting loadout of a build: the wand, the tag weapon, then the tree weapons. */
export function startingWeaponsFor(build: BotBuild, starting: readonly WeaponId[]): WeaponId[] {
  const weapons: WeaponId[] = ['sparkWand'];

  if (build !== 'none') {
    const tagWeapon = buildWeapons[build];

    if (!weapons.includes(tagWeapon)) {
      weapons.push(tagWeapon);
    }
  }

  for (const id of starting) {
    if (weapons.length >= playerLimits.maxWeapons) {
      break;
    }

    if (!weapons.includes(id)) {
      weapons.push(id);
    }
  }

  return weapons;
}

/** Prefer a weapon of the build tag, then any tagged card, then the first one. */
function pickCard(cards: readonly ChoiceCard[], build: BotBuild): ChoiceCard {
  if (build !== 'none') {
    const taggedWeapon = cards.find((card) => card.kind === 'weapon' && card.tags.includes(build));

    if (taggedWeapon !== undefined) {
      return taggedWeapon;
    }

    const tagged = cards.find((card) => card.tags.includes(build));

    if (tagged !== undefined) {
      return tagged;
    }
  }

  const first = cards[0];

  if (first === undefined) {
    throw new Error('pickCard needs at least one card');
  }

  return first;
}

/** Same preference for the mutation offer; mutations are usually untagged. */
function pickMutation(mutations: readonly UpgradeDefinition[], build: BotBuild): UpgradeDefinition {
  if (build !== 'none') {
    const tagged = mutations.find((mutation) => mutation.tags.includes(build));

    if (tagged !== undefined) {
      return tagged;
    }
  }

  const first = mutations[0];

  if (first === undefined) {
    throw new Error('pickMutation needs at least one mutation');
  }

  return first;
}

function applyCard(player: PlayerState, card: ChoiceCard): void {
  if (card.kind === 'weapon') {
    equipWeapon(player, card.id);
    return;
  }

  applyUpgrade(player, card.upgrade);
}

/** The last wave room of a biome offers a mutation while slots remain. */
function shouldOfferMutation(roomIndex: number, player: PlayerState): boolean {
  return (
    roomIndexInBiome(roomIndex) === runStructure.waveRoomsPerBiome - 1 &&
    mutationCount(player) < mutationConfig.maxPerRun
  );
}

function maxStepsFor(kind: 'wave' | 'boss', bossMaxSeconds: number): number {
  const seconds =
    kind === 'boss' ? bossMaxSeconds : roomConfig.durationSeconds + botConfig.maxOvertimeSeconds;

  return Math.ceil(seconds / simConfig.fixedStep);
}

function makeResult(
  seed: number,
  build: BotBuild,
  tree: RunTree,
  status: FullRunResult['status'],
  roomsCleared: number,
  lastRoomIndex: number,
  bossesDefeated: number,
  elapsedSeconds: number,
  hp: number,
  shards: number,
  weapons: number,
  upgrades: number,
): FullRunResult {
  return {
    seed,
    build,
    tree,
    status,
    roomsCleared,
    lastRoomIndex,
    bossesDefeated,
    elapsedSeconds,
    hp,
    shards,
    weapons,
    upgrades,
  };
}

/**
 * Simulate one complete run with the balance bot.
 *
 * The build is carried by reference (`StatBlock`, `TagCounter`) and rebuilt into
 * a fresh `World` and player for every room, exactly like `GameScene` does on a
 * scene restart. HP, shards, revives, weapons and upgrade ids travel as values.
 */
export function simulateFullRun(seed: number, options: FullRunOptions = {}): FullRunResult {
  if (!Number.isFinite(seed)) {
    throw new Error(`simulateFullRun needs a finite seed, got ${seed}`);
  }

  const build = options.build ?? 'none';
  const tree = options.tree ?? 'none';
  const bossMaxSeconds = options.bossMaxSeconds ?? botConfig.bossMaxSeconds;
  const bonuses = metaRunBonuses(tree === 'full' ? metaNodes.map((node) => node.id) : []);
  const stats = new StatBlock(characterBaseStats(defaultCharacterId));

  stats.addModifiers(bonuses.playerModifiers);

  let weaponIds = startingWeaponsFor(build, bonuses.startingWeapons);
  const tags = new TagCounter(weaponIds.map((id) => weaponDefinitions[id].tag));
  let upgrades: string[] = [];
  let hp = stats.get('maxHp');
  let shards = 0;
  let revives = bonuses.revives;
  let bossesDefeated = 0;
  let elapsedSeconds = 0;
  let roomsCleared = 0;

  for (let roomIndex = 0; roomIndex < runStructure.totalRooms; roomIndex += 1) {
    const world = new World({ seed });
    const player = createPlayer(world, {
      stats,
      tags,
      weapons: weaponIds,
      upgrades,
      abilityId: 'pause',
      revives,
    });

    if (player === null) {
      throw new Error('simulateFullRun could not spawn the player');
    }

    player.entity.hp = Math.min(player.entity.maxHp, Math.max(1, hp));
    world.shardsCollected = shards;

    const room = createRoom(world, roomIndex, biomeIdForRoom(roomIndex));

    installSynergies(world);
    installMutationHooks(world);

    const maxSteps = maxStepsFor(room.kind, bossMaxSeconds);
    let steps = 0;

    while (room.status === 'active' && steps < maxSteps) {
      world.step(botInput(world));
      steps += 1;
    }

    elapsedSeconds += room.elapsed;
    hp = player.entity.hp;
    shards = world.shardsCollected;
    revives = player.revives;
    weaponIds = player.weapons.map((weapon) => weapon.id);
    upgrades = [...player.upgrades];

    if (room.status === 'lost' || !player.alive) {
      return makeResult(
        seed,
        build,
        tree,
        'lost',
        roomsCleared,
        roomIndex,
        bossesDefeated,
        elapsedSeconds,
        hp,
        shards,
        weaponIds.length,
        upgrades.length,
      );
    }

    if (room.status === 'active') {
      return makeResult(
        seed,
        build,
        tree,
        'timeout',
        roomsCleared,
        roomIndex,
        bossesDefeated,
        elapsedSeconds,
        hp,
        shards,
        weaponIds.length,
        upgrades.length,
      );
    }

    roomsCleared += 1;

    if (isBossRoom(roomIndex)) {
      bossesDefeated += 1;

      if (roomIndex + 1 >= runStructure.totalRooms) {
        return makeResult(
          seed,
          build,
          tree,
          'won',
          roomsCleared,
          roomIndex,
          bossesDefeated,
          elapsedSeconds,
          hp,
          shards,
          weaponIds.length,
          upgrades.length,
        );
      }

      const staging = createStagingState(hp, player.entity.maxHp, shards);

      if (canRest(staging)) {
        const rested = restAtStaging(staging);

        hp = rested.hp;
        shards = rested.shards;
      }

      continue;
    }

    const portals = rollPortals(seed, roomIndex);
    const hurt =
      player.entity.maxHp > 0 &&
      player.entity.hp / player.entity.maxHp < botConfig.healPortalThreshold;
    const chosen = hurt && portals[1].type === 'heal' ? portals[1] : portals[0];

    applyPortalReward(player, world, chosen);

    if (shouldOfferMutation(roomIndex, player)) {
      const mutations = createMutationChoice(seed, roomIndex, player);

      if (mutations.length > 0) {
        applyUpgrade(player, pickMutation(mutations, build));
      }
    } else if (chosen.type === 'upgrade') {
      const cards = createRoomChoice(
        seed,
        roomIndex,
        player.stats.get('luck'),
        player,
        3 + bonuses.extraChoices,
      );

      if (cards.length > 0) {
        applyCard(player, pickCard(cards, build));
      }
    }

    hp = player.entity.hp;
    shards = world.shardsCollected;
  }

  // The loop returns on the final boss; this is only a safety net.
  return makeResult(
    seed,
    build,
    tree,
    'won',
    roomsCleared,
    runStructure.totalRooms - 1,
    bossesDefeated,
    elapsedSeconds,
    hp,
    shards,
    weaponIds.length,
    upgrades.length,
  );
}

function average(
  results: readonly FullRunResult[],
  pick: (result: FullRunResult) => number,
): number {
  return results.reduce((sum, result) => sum + pick(result), 0) / results.length;
}

/** Aggregate a batch of full runs for the CLI and the balance report. */
export function summarizeFull(results: readonly FullRunResult[]): FullRunSummary {
  if (results.length === 0) {
    throw new Error('summarizeFull needs at least one run');
  }

  const wins = results.filter((result) => result.status === 'won').length;
  const losses = results.filter((result) => result.status === 'lost').length;
  const timeouts = results.filter((result) => result.status === 'timeout').length;
  const deathsByBiome = [0, 0, 0];

  for (const result of results) {
    if (result.status !== 'won') {
      const biome = biomeIndexForRoom(result.lastRoomIndex);

      deathsByBiome[biome] = (deathsByBiome[biome] ?? 0) + 1;
    }
  }

  return {
    runs: results.length,
    wins,
    losses,
    timeouts,
    winRate: wins / results.length,
    avgRoomsCleared: average(results, (result) => result.roomsCleared),
    avgSeconds: average(results, (result) => result.elapsedSeconds),
    avgHp: average(results, (result) => result.hp),
    avgShards: average(results, (result) => result.shards),
    avgBosses: average(results, (result) => result.bossesDefeated),
    deathsByBiome,
  };
}
