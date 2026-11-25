import { describe, expect, it } from 'vitest';
import { playerLimits } from '../../src/data/player';
import { depthNumerals, echoNames } from '../../src/data/run-end';
import { combatTags } from '../../src/data/tags';
import type { ContentTag } from '../../src/data/tags';
import type { WeaponId } from '../../src/data/weapons';
import { createEchoPreview } from '../../src/meta/echo-preview';
import { emptyTagCounts } from '../../src/sim/tags';
import type { TagCounts } from '../../src/sim/tags';

function counts(partial: Partial<Record<ContentTag, number>> = {}): TagCounts {
  const result = emptyTagCounts();

  for (const tag of combatTags) {
    const value = partial[tag];

    if (value !== undefined) {
      result[tag] = value;
    }
  }

  return result;
}

const allWeapons: WeaponId[] = [
  'sparkWand',
  'fireball',
  'thorns',
  'orbitBlades',
  'spiritSummon',
  'sparkWand',
];

describe('createEchoPreview', () => {
  it.each(combatTags)('names the echo after the %s tag', (tag) => {
    const preview = createEchoPreview({ weaponIds: [], tags: counts({ [tag]: 3 }), depthIndex: 0 });

    expect(preview.dominantTag).toBe(tag);
    expect(preview.name).toBe(`${echoNames[tag]} I`);
  });

  it('falls back to an unnamed echo for an untagged build', () => {
    const preview = createEchoPreview({ weaponIds: [], tags: counts(), depthIndex: 0 });

    expect(preview.dominantTag).toBeNull();
    expect(preview.name).toBe(`${echoNames.none} I`);
  });

  it('resolves ties by the fixed tag order', () => {
    const preview = createEchoPreview({
      weaponIds: [],
      tags: counts({ fire: 2, poison: 2 }),
      depthIndex: 1,
    });

    expect(preview.dominantTag).toBe('fire');
  });

  it('adds every depth numeral', () => {
    for (const [index, numeral] of depthNumerals.entries()) {
      const preview = createEchoPreview({
        weaponIds: [],
        tags: counts({ fire: 1 }),
        depthIndex: index,
      });

      expect(preview.name).toBe(`${echoNames.fire} ${numeral}`);
      expect(preview.depthIndex).toBe(index);
    }
  });

  const hostileDepths: Array<[string, number, string]> = [
    ['negative', -5, 'I'],
    ['fractional', 2.9, 'III'],
    ['NaN', Number.NaN, 'I'],
    ['huge', 99, depthNumerals[depthNumerals.length - 1]],
  ];

  it.each(hostileDepths)('clamps a %s depth', (_label, depthIndex, numeral) => {
    const preview = createEchoPreview({ weaponIds: [], tags: counts({ fire: 1 }), depthIndex });

    expect(preview.name).toBe(`${echoNames.fire} ${numeral}`);
  });

  it('keeps at most the weapon slots and copies the list', () => {
    const preview = createEchoPreview({
      weaponIds: allWeapons,
      tags: counts({ guard: 1 }),
      depthIndex: 2,
    });

    expect(preview.weaponIds).toHaveLength(playerLimits.maxWeapons);
    expect(preview.weaponIds).toEqual(allWeapons.slice(0, playerLimits.maxWeapons));
    expect(preview.weaponIds).not.toBe(allWeapons);
    expect(allWeapons).toHaveLength(6);
  });

  it('keeps the tag counts it was given', () => {
    const tags = counts({ summon: 4 });
    const preview = createEchoPreview({ weaponIds: [], tags, depthIndex: 1 });

    expect(preview.tags).toBe(tags);
    expect(preview.tags.summon).toBe(4);
  });
});
