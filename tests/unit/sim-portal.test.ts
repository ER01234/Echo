import { describe, expect, it } from 'vitest';
import { portalDefinitions } from '../../src/data/portals';
import { createPlayer } from '../../src/sim/player';
import { applyPortalReward, availableAlternatives, rollPortals } from '../../src/sim/portal';
import { World } from '../../src/sim/world';

function makeWorld(): World {
  return new World({ seed: 42 });
}

function makePlayer(world: World) {
  const player = createPlayer(world, { weapons: [] });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

describe('portal rolls', () => {
  it('always offers one upgrade and one distinct trade-off', () => {
    for (const roomIndex of [0, 1, 2]) {
      const portals = rollPortals(42, roomIndex);

      expect(portals).toHaveLength(2);
      expect(portals[0].type).toBe('upgrade');
      expect(portals[1].type).not.toBe('upgrade');
      expect(portals[0]).not.toBe(portals[1]);
    }
  });

  it('keeps the elite portal for rooms before the last wave of every biome', () => {
    expect(availableAlternatives(0)).toContain('elite');
    expect(availableAlternatives(1)).toContain('elite');
    expect(availableAlternatives(2)).not.toContain('elite');
    expect(availableAlternatives(4)).toContain('elite');
    expect(availableAlternatives(5)).toContain('elite');
    expect(availableAlternatives(6)).not.toContain('elite');
    expect(availableAlternatives(8)).toContain('elite');
    expect(availableAlternatives(9)).toContain('elite');
    expect(availableAlternatives(10)).not.toContain('elite');
  });

  it('is reproducible by seed and room', () => {
    expect(rollPortals(42, 1)).toEqual(rollPortals(42, 1));
    expect(rollPortals(42, 1)).not.toEqual(rollPortals(43, 1));
    expect(rollPortals(42, 1)).not.toEqual(rollPortals(42, 2));
  });

  it('rejects invalid arguments', () => {
    expect(() => rollPortals(Number.NaN, 0)).toThrow(/seed/i);
    expect(() => rollPortals(42, -1)).toThrow(/room index/i);
    expect(() => rollPortals(42, 1.5)).toThrow(/room index/i);
  });
});

describe('portal rewards', () => {
  it('heals and caps at max HP', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    player.entity.hp = 60;
    applyPortalReward(player, world, portalDefinitions.heal);

    expect(player.entity.hp).toBe(60 + (portalDefinitions.heal.reward ?? 0));

    player.entity.hp = 95;
    applyPortalReward(player, world, portalDefinitions.heal);

    expect(player.entity.hp).toBe(100);
  });

  it('adds shards for shard and elite portals', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    world.shardsCollected = 5;
    applyPortalReward(player, world, portalDefinitions.shards);
    expect(world.shardsCollected).toBe(5 + (portalDefinitions.shards.reward ?? 0));

    applyPortalReward(player, world, portalDefinitions.elite);
    expect(world.shardsCollected).toBe(
      5 + (portalDefinitions.shards.reward ?? 0) + (portalDefinitions.elite.reward ?? 0),
    );
  });

  it('does nothing for the upgrade portal', () => {
    const world = makeWorld();
    const player = makePlayer(world);

    player.entity.hp = 50;
    world.shardsCollected = 7;
    applyPortalReward(player, world, portalDefinitions.upgrade);

    expect(player.entity.hp).toBe(50);
    expect(world.shardsCollected).toBe(7);
  });
});
