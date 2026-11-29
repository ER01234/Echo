import { describe, expect, it } from 'vitest';
import { playerLimits } from '../../src/data/player';
import { weaponDefinitions } from '../../src/data/weapons';
import type { WeaponId } from '../../src/data/weapons';
import { createRoomChoice } from '../../src/sim/choice';
import { spawnEnemy } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { equipWeapon, orbitBladePositions } from '../../src/sim/weapon';
import { World } from '../../src/sim/world';

function makeWorld(seed = 7): World {
  return new World({ seed });
}

function makePlayer(world: World, weapons: readonly WeaponId[]) {
  const player = createPlayer(world, { weapons });

  if (player === null) {
    throw new Error('test world could not spawn a player');
  }

  return player;
}

function spawnAt(world: World, x: number, y: number, hp = 100) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('test world could not spawn an enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

function stepUntil(world: World, predicate: () => boolean, maxSteps = 120): boolean {
  for (let step = 0; step < maxSteps; step += 1) {
    world.step();

    if (predicate()) {
      return true;
    }
  }

  return false;
}

describe('weapon loadout', () => {
  it('starts with the Spark Wand by default', () => {
    const world = makeWorld();
    const player = createPlayer(world);

    expect(player?.weapons.map((weapon) => weapon.id)).toEqual(['sparkWand']);
  });

  it('equips distinct weapons up to the slot limit and adds their tags', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand']);

    expect(equipWeapon(player, 'fireball')).toBe(true);
    expect(equipWeapon(player, 'thorns')).toBe(true);
    expect(equipWeapon(player, 'orbitBlades')).toBe(true);
    expect(player.weapons).toHaveLength(playerLimits.maxWeapons);
    expect(equipWeapon(player, 'spiritSummon')).toBe(false);
    expect(equipWeapon(player, 'fireball')).toBe(false);
    expect(player.tags.get('fire')).toBe(1);
    expect(player.tags.get('poison')).toBe(1);
    expect(player.tags.get('guard')).toBe(1);
  });

  it('creates the requested loadout for tests and runs', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['fireball', 'spiritSummon']);

    expect(player.weapons.map((weapon) => weapon.id)).toEqual(['fireball', 'spiritSummon']);
  });
});

describe('fireball', () => {
  it('hits, blasts the area and applies Burning', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['fireball']);
    const enemy = spawnAt(world, 900, 600);

    const hit = stepUntil(world, () => enemy.statuses.some((status) => status.id === 'burning'));

    expect(hit).toBe(true);
    expect(enemy.entity.hp).toBeLessThan(100);
    expect(world.effects.length).toBeGreaterThan(0);
    expect(world.effects[0].radius).toBe(weaponDefinitions.fireball.explosion?.radius);
    expect(player.weapons[0].cooldown).toBeGreaterThan(0);
  });
});

describe('poison thorns', () => {
  it('leaves a puddle that keeps applying poison', () => {
    const world = makeWorld();
    makePlayer(world, ['thorns']);
    const enemy = spawnAt(world, 900, 600);

    const hit = stepUntil(world, () => world.puddles.length > 0);

    expect(hit).toBe(true);

    const poison = enemy.statuses.find((status) => status.id === 'poison');

    expect(poison).toBeDefined();
    expect(poison?.stacks).toBeGreaterThanOrEqual(1);
    expect(world.puddles[0].radius).toBe(weaponDefinitions.thorns.puddle?.radius);

    const beforeStacks = poison?.stacks ?? 0;

    for (let step = 0; step < 40; step += 1) {
      world.step();
    }

    const afterStacks = enemy.statuses.find((status) => status.id === 'poison')?.stacks ?? 0;

    expect(afterStacks).toBeGreaterThan(beforeStacks);
  });
});

describe('orbit blades', () => {
  it('damages an enemy touching a rotating blade', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['orbitBlades']);
    const enemy = spawnAt(world, player.entity.x + 70, player.entity.y);

    world.step();

    expect(enemy.entity.hp).toBeLessThan(100);
    expect(player.weapons[0].cooldown).toBeGreaterThan(0);
  });

  it('places blades evenly around the player', () => {
    const positions = orbitBladePositions(800, 600, 70, 2, 0);

    expect(positions).toHaveLength(2);
    expect(positions[0].x).toBeCloseTo(870, 10);
    expect(positions[1].x).toBeCloseTo(730, 10);
  });
});

describe('spirit summon', () => {
  it('spawns a friendly spirit that follows and shoots', () => {
    const world = makeWorld();
    makePlayer(world, ['spiritSummon']);
    const enemy = spawnAt(world, 900, 600);

    world.step();

    expect(world.summons).toHaveLength(weaponDefinitions.spiritSummon.summon.count);
    expect(world.summons[0].entity.kind).toBe('summon');
    expect(world.summons[0].entity.team).toBe(0);

    const shot = stepUntil(world, () => enemy.entity.hp < 100);

    expect(shot).toBe(true);
  });
});

describe('post-room weapon card', () => {
  it('offers one unowned weapon while a slot is free', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand']);
    const cards = createRoomChoice(42, 0, 0, player);

    expect(cards).toHaveLength(3);
    expect(cards.filter((card) => card.kind === 'weapon')).toHaveLength(1);
    expect(cards.filter((card) => card.kind === 'upgrade')).toHaveLength(2);
    expect(new Set(cards.map((card) => card.id)).size).toBe(3);

    const weaponCard = cards.find((card) => card.kind === 'weapon');

    expect(weaponCard?.kind).toBe('weapon');

    if (weaponCard?.kind === 'weapon') {
      expect(weaponCard.id).not.toBe('sparkWand');
      expect(equipWeapon(player, weaponCard.id)).toBe(true);
      expect(player.weapons.some((weapon) => weapon.id === weaponCard.id)).toBe(true);
    }
  });

  it('offers only passives when all four slots are filled', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand', 'fireball', 'thorns', 'orbitBlades']);
    const cards = createRoomChoice(42, 0, 0, player);

    expect(cards).toHaveLength(3);
    expect(cards.every((card) => card.kind === 'upgrade')).toBe(true);
  });

  it('offers four distinct cards when the meta node widens the choice', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['sparkWand', 'fireball', 'thorns', 'orbitBlades']);
    const cards = createRoomChoice(42, 0, 0, player, 4);

    expect(cards).toHaveLength(4);
    expect(new Set(cards.map((card) => card.id)).size).toBe(4);
  });

  it('is deterministic and avoids duplicate cards', () => {
    const worldA = makeWorld();
    const worldB = makeWorld();
    const playerA = makePlayer(worldA, ['sparkWand']);
    const playerB = makePlayer(worldB, ['sparkWand']);

    const cardsA = createRoomChoice(12, 3, 0.2, playerA);
    const cardsB = createRoomChoice(12, 3, 0.2, playerB);

    expect(cardsA.map((card) => card.id)).toEqual(cardsB.map((card) => card.id));
    expect(new Set(cardsA.map((card) => card.id)).size).toBe(cardsA.length);
  });
});
