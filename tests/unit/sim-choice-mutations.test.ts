import { describe, expect, it } from 'vitest';
import { mutationConfig, mutationList } from '../../src/data/mutations';
import { playerLimits } from '../../src/data/player';
import type { WeaponId } from '../../src/data/weapons';
import { createMutationChoice, createRoomChoice } from '../../src/sim/choice';
import { createPlayer } from '../../src/sim/player';
import { World } from '../../src/sim/world';

function makePlayer(
  world: World,
  weapons: readonly WeaponId[] = [],
  upgrades: readonly string[] = [],
) {
  const player = createPlayer(world, { weapons, upgrades });

  if (player === null) {
    throw new Error('expected a player');
  }

  return player;
}

describe('mutation choice', () => {
  it('offers three distinct mutations', () => {
    const world = new World({ seed: 1 });
    const player = makePlayer(world);
    const cards = createMutationChoice(42, 2, player);

    expect(cards).toHaveLength(mutationConfig.cards);
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);

    for (const card of cards) {
      expect(card.kind).toBe('mutation');
    }
  });

  it('is deterministic for the same seed and room', () => {
    const playerA = makePlayer(new World({ seed: 1 }));
    const playerB = makePlayer(new World({ seed: 1 }));

    expect(createMutationChoice(42, 6, playerA).map((card) => card.id)).toEqual(
      createMutationChoice(42, 6, playerB).map((card) => card.id),
    );
    expect(createMutationChoice(42, 6, playerA).map((card) => card.id)).not.toEqual(
      createMutationChoice(43, 6, playerA).map((card) => card.id),
    );
  });

  it('never offers a mutation the build already has', () => {
    const world = new World({ seed: 1 });
    const owned = mutationList()
      .slice(0, mutationList().length - 2)
      .map((mutation) => mutation.id);
    const player = makePlayer(world, [], owned);
    const cards = createMutationChoice(7, 2, player);

    for (const card of cards) {
      expect(owned).not.toContain(card.id);
    }
  });

  it('returns an empty list when every mutation is owned', () => {
    const world = new World({ seed: 1 });
    const player = makePlayer(
      world,
      [],
      mutationList().map((mutation) => mutation.id),
    );

    expect(createMutationChoice(42, 10, player)).toEqual([]);
  });

  it('rejects invalid arguments', () => {
    const player = makePlayer(new World({ seed: 1 }));

    expect(() => createMutationChoice(Number.NaN, 0, player)).toThrow(/seed/i);
    expect(() => createMutationChoice(42, -1, player)).toThrow(/room index/i);
    expect(() => createMutationChoice(42, 0, player, 0)).toThrow(/count/i);
  });
});

describe('normal upgrade choice', () => {
  it('never mixes mutations into the post-room offer', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const roomIndex of [0, 1, 2]) {
        const world = new World({ seed });
        const player = makePlayer(world, ['sparkWand', 'fireball']);
        const cards = createRoomChoice(seed, roomIndex, 0, player);

        for (const card of cards) {
          if (card.kind === 'upgrade') {
            expect(card.upgrade.kind).toBe('passive');
          }
        }
      }
    }
  });

  it('still fills the three cards when weapon slots are full', () => {
    const world = new World({ seed: 1 });
    const player = makePlayer(world, [
      'sparkWand',
      'fireball',
      'thorns',
      'orbitBlades',
    ] as WeaponId[]);

    expect(player.weapons).toHaveLength(playerLimits.maxWeapons);

    const cards = createRoomChoice(42, 2, 0, player);

    expect(cards).toHaveLength(3);
    expect(cards.every((card) => card.kind === 'upgrade')).toBe(true);
  });
});
