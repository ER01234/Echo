import { describe, expect, it } from 'vitest';
import { synergyDefinitions } from '../../src/data/synergies';
import type { SynergyId } from '../../src/data/synergies';
import type { WeaponId } from '../../src/data/weapons';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { createPlayer } from '../../src/sim/player';
import { applyStatus } from '../../src/sim/status';
import { activeSynergies, installSynergies } from '../../src/sim/synergy';
import { World } from '../../src/sim/world';

function makeWorld(seed = 7): World {
  return new World({ seed });
}

function setupFor(id: SynergyId, weapons: readonly WeaponId[] = []) {
  const definition = synergyDefinitions[id];
  const world = makeWorld();
  const player = createPlayer(world, { weapons });

  if (player === null) {
    throw new Error('test world could not spawn a player');
  }

  player.tags.add(definition.tags);
  installSynergies(world);

  return { world, player, definition };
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

function hasStatus(
  enemy: { readonly statuses: ReadonlyArray<{ readonly id: string }> },
  status: string,
): boolean {
  return enemy.statuses.some((active) => active.id === status);
}

describe('synergy activation', () => {
  it('activates only when both required tags are present', () => {
    const { player, definition } = setupFor('toxicFire');

    expect(activeSynergies(player).map((synergy) => synergy.id)).toContain(definition.id);

    player.tags.remove(['poison']);

    expect(activeSynergies(player)).toEqual([]);
  });

  it('installs handlers only once per world', () => {
    const world = makeWorld();

    installSynergies(world);
    const size = world.triggers.size;
    installSynergies(world);

    expect(world.triggers.size).toBe(size);
  });
});

describe('synergy effects', () => {
  it('toxicFire spreads poison when a burning enemy dies', () => {
    const { world } = setupFor('toxicFire');
    const source = spawnAt(world, 900, 600, 1);
    const nearby = spawnAt(world, 930, 600);

    applyStatus(world, source, 'burning');
    damageEnemy(world, source.entity, 10);

    expect(hasStatus(nearby, 'poison')).toBe(true);
  });

  it('plasmaBurst explodes and burns around a shocked death', () => {
    const { world } = setupFor('plasmaBurst');
    const source = spawnAt(world, 900, 600, 1);
    const nearby = spawnAt(world, 940, 600);

    applyStatus(world, source, 'shock');
    damageEnemy(world, source.entity, 10);

    expect(nearby.entity.hp).toBeLessThan(100);
    expect(hasStatus(nearby, 'burning')).toBe(true);
  });

  it('fireWave burns nearby enemies when the player dashes', () => {
    const { world, player } = setupFor('fireWave');
    const nearby = spawnAt(world, player.entity.x + 50, player.entity.y);

    world.step({ moveX: 0, moveY: 0, dash: true });

    expect(nearby.entity.hp).toBeLessThan(100);
    expect(hasStatus(nearby, 'burning')).toBe(true);
  });

  it('arcBlades shocks enemies hit by orbit blades', () => {
    const { world, player } = setupFor('arcBlades', ['orbitBlades']);
    const nearby = spawnAt(world, player.entity.x + 70, player.entity.y);

    world.step();

    expect(hasStatus(nearby, 'shock')).toBe(true);
  });

  it('flamingSpirit burns enemies hit by a spirit', () => {
    const { world } = setupFor('flamingSpirit', ['spiritSummon']);
    const target = spawnAt(world, 900, 600);

    const hit = stepUntil(world, () => hasStatus(target, 'burning'));

    expect(hit).toBe(true);
  });

  it('chargedSpirit shocks the area around a spirit hit', () => {
    const { world } = setupFor('chargedSpirit', ['spiritSummon']);
    const target = spawnAt(world, 900, 600);
    const nearby = spawnAt(world, 940, 600);

    const hit = stepUntil(world, () => hasStatus(nearby, 'shock'));

    expect(hit).toBe(true);
    expect(target.entity.active).toBe(true);
  });

  it('toxicSlime leaves a poison puddle where a poisoned enemy dies', () => {
    const { world } = setupFor('toxicSlime');
    const source = spawnAt(world, 900, 600, 1);
    const nearby = spawnAt(world, 930, 600);

    applyStatus(world, source, 'poison');
    damageEnemy(world, source.entity, 10);

    expect(world.puddles).toHaveLength(1);

    const poisoned = stepUntil(world, () => hasStatus(nearby, 'poison'));

    expect(poisoned).toBe(true);
  });

  it('venomTrail leaves a poison puddle when the player dashes', () => {
    const { world, player } = setupFor('venomTrail');
    const nearby = spawnAt(world, player.entity.x + 20, player.entity.y);

    world.step({ moveX: 0, moveY: 0, dash: true });

    expect(world.puddles).toHaveLength(1);

    const poisoned = stepUntil(world, () => hasStatus(nearby, 'poison'));

    expect(poisoned).toBe(true);
  });

  it('does nothing when the build lacks one of the tags', () => {
    const world = makeWorld();
    const player = createPlayer(world, { weapons: [] });

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    player.tags.add(['fire']);
    installSynergies(world);

    const source = spawnAt(world, 900, 600, 1);
    const nearby = spawnAt(world, 930, 600);

    applyStatus(world, source, 'burning');
    damageEnemy(world, source.entity, 10);

    expect(hasStatus(nearby, 'poison')).toBe(false);
  });
});
