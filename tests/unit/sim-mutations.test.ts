import { describe, expect, it } from 'vitest';
import { mutationConfig } from '../../src/data/mutations';
import { portalDefinitions } from '../../src/data/portals';
import { upgradeDefinitions } from '../../src/data/upgrades';
import { damageEnemy, spawnEnemy } from '../../src/sim/enemy';
import { applyPortalReward } from '../../src/sim/portal';
import { createPlayer } from '../../src/sim/player';
import { applyUpgrade } from '../../src/sim/upgrade';
import { installMutationHooks, mutationCount } from '../../src/sim/mutations';
import { World } from '../../src/sim/world';

function makeWorld(seed = 42): World {
  return new World({ seed });
}

function makePlayer(world: World, upgrades: readonly string[] = []) {
  const player = createPlayer(world, { weapons: [], upgrades });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

function spawnAt(world: World, x: number, y: number, hp = 100) {
  const enemy = spawnEnemy(world, 'crawler', x, y);

  if (enemy === null) {
    throw new Error('expected an enemy');
  }

  enemy.entity.hp = hp;
  enemy.entity.maxHp = hp;

  return enemy;
}

describe('blood pact', () => {
  it('heals on kills', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['bloodPact']);

    installMutationHooks(world);
    player.entity.hp = 50;

    const victim = spawnAt(world, 900, 600, 1);

    damageEnemy(world, victim.entity, 10);

    expect(player.entity.hp).toBe(50 + mutationConfig.bloodPactHeal);
  });

  it('blocks the usual max-HP upgrade heal', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['bloodPact']);

    player.entity.hp = 50;

    applyUpgrade(player, upgradeDefinitions.thickHide);

    expect(player.entity.maxHp).toBe(120);
    expect(player.entity.hp).toBe(50);
  });

  it('blocks the heal portal', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['bloodPact']);

    player.entity.hp = 50;
    applyPortalReward(player, world, portalDefinitions.heal);

    expect(player.entity.hp).toBe(50);
  });
});

describe('ember trail', () => {
  it('leaves a burning puddle on a dash', () => {
    const world = makeWorld();
    makePlayer(world, ['emberTrail']);
    installMutationHooks(world);

    world.step({ moveX: 0, moveY: 0, dash: true });

    expect(world.puddles).toHaveLength(1);
    expect(world.puddles[0]?.status).toBe('burning');
  });

  it('does nothing without the mutation', () => {
    const world = makeWorld();
    makePlayer(world);
    installMutationHooks(world);

    world.step({ moveX: 0, moveY: 0, dash: true });

    expect(world.puddles).toHaveLength(0);
  });
});

describe('vampirism', () => {
  it('heals every tenth hit', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['vampirism']);

    installMutationHooks(world);
    player.entity.hp = 50;

    for (let hit = 0; hit < mutationConfig.vampirismEvery - 1; hit += 1) {
      world.emit({
        type: 'onHit',
        sourceId: player.entity.id,
        targetId: 999,
        amount: 1,
        tags: [],
        x: 0,
        y: 0,
      });
    }

    expect(player.entity.hp).toBe(50);

    world.emit({
      type: 'onHit',
      sourceId: player.entity.id,
      targetId: 999,
      amount: 1,
      tags: [],
      x: 0,
      y: 0,
    });

    expect(player.entity.hp).toBe(50 + mutationConfig.vampirismHeal);
  });
});

describe('mutation bookkeeping', () => {
  it('counts only mutation ids', () => {
    const world = makeWorld();
    const player = makePlayer(world, ['bloodPact', 'thickHide']);

    expect(mutationCount(player)).toBe(1);
  });

  it('installs hooks once per world', () => {
    const world = makeWorld();

    installMutationHooks(world);
    const size = world.triggers.size;
    installMutationHooks(world);

    expect(world.triggers.size).toBe(size);
  });
});
