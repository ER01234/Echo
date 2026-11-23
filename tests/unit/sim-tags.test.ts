import { describe, expect, it } from 'vitest';
import { combatTags } from '../../src/data/tags';
import { upgradeDefinitions } from '../../src/data/upgrades';
import { weaponDefinitions } from '../../src/data/weapons';
import { createPlayer } from '../../src/sim/player';
import { TagCounter, countTags, dominantTag, emptyTagCounts } from '../../src/sim/tags';
import { applyUpgrade } from '../../src/sim/upgrade';
import { World } from '../../src/sim/world';

describe('tag counting', () => {
  it('starts with every tag present at zero', () => {
    const counts = emptyTagCounts();

    expect(Object.keys(counts)).toEqual([...combatTags]);
    expect(combatTags.every((tag) => counts[tag] === 0)).toBe(true);
  });

  it('counts one occurrence per tag entry', () => {
    const counts = countTags([{ tags: ['fire', 'fire'] }, { tags: ['poison'] }, { tags: [] }]);

    expect(counts.fire).toBe(2);
    expect(counts.poison).toBe(1);
    expect(counts.lightning).toBe(0);
    expect(Object.isFrozen(counts)).toBe(true);
  });

  it('returns no dominant tag for an empty build', () => {
    expect(dominantTag(emptyTagCounts())).toBeNull();
  });

  it('picks the most frequent tag', () => {
    const counts = countTags([{ tags: ['guard', 'guard', 'guard'] }, { tags: ['fire'] }]);

    expect(dominantTag(counts)).toBe('guard');
  });

  it('breaks ties by the fixed combat tag order', () => {
    expect(dominantTag(countTags([{ tags: ['guard'] }, { tags: ['fire'] }]))).toBe('fire');
    expect(dominantTag(countTags([{ tags: ['lightning'] }, { tags: ['poison'] }]))).toBe('poison');
    expect(dominantTag(countTags([{ tags: ['summon'] }, { tags: ['guard'] }]))).toBe('summon');
  });
});

describe('TagCounter', () => {
  it('adds, removes and reports totals', () => {
    const counter = new TagCounter(['fire', 'lightning']);

    expect(counter.get('fire')).toBe(1);
    expect(counter.total).toBe(2);

    counter.add(['fire', 'fire']);
    expect(counter.get('fire')).toBe(3);
    expect(counter.total).toBe(4);

    counter.remove(['fire']);
    expect(counter.get('fire')).toBe(2);

    counter.remove(['fire', 'fire', 'fire']);
    expect(counter.get('fire')).toBe(0);
    expect(counter.total).toBe(1);
  });

  it('never goes below zero when removing missing tags', () => {
    const counter = new TagCounter();

    counter.remove(['poison']);

    expect(counter.get('poison')).toBe(0);
  });

  it('snapshots a frozen copy that does not follow later changes', () => {
    const counter = new TagCounter(['fire']);
    const snapshot = counter.snapshot();

    counter.add(['fire', 'guard']);

    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(snapshot.fire).toBe(1);
    expect(snapshot.guard).toBe(0);
    expect(counter.get('fire')).toBe(2);
  });

  it('finds the dominant tag and clears back to empty', () => {
    const counter = new TagCounter(['guard', 'guard', 'lightning']);

    expect(counter.dominant()).toBe('guard');

    counter.clear();

    expect(counter.total).toBe(0);
    expect(counter.dominant()).toBeNull();
  });
});

describe('tags in the player build', () => {
  it('accepts an existing counter and keeps the reference', () => {
    const world = new World({ seed: 1 });
    const counter = new TagCounter(['fire']);
    const player = createPlayer(world, { tags: counter });

    expect(player?.tags).toBe(counter);
    expect(player?.tags.get('fire')).toBe(1);
  });

  it('starts with an empty counter by default', () => {
    const world = new World({ seed: 1 });
    const player = createPlayer(world);

    expect(player?.tags.total).toBe(0);
  });

  it('adds upgrade tags when an upgrade is applied', () => {
    const world = new World({ seed: 1 });
    const player = createPlayer(world);

    if (player === null) {
      throw new Error('test world could not spawn a player');
    }

    applyUpgrade(player, upgradeDefinitions.thickHide);
    applyUpgrade(player, upgradeDefinitions.rapidSpark);
    applyUpgrade(player, upgradeDefinitions.honedEdge);

    expect(player.tags.get('guard')).toBe(1);
    expect(player.tags.get('lightning')).toBe(1);
    expect(player.tags.total).toBe(2);
  });

  it('counts tags from weapons and upgrades together', () => {
    const counts = countTags([
      upgradeDefinitions.thickHide,
      upgradeDefinitions.rapidSpark,
      { tags: [weaponDefinitions.sparkWand.tag] },
    ]);

    expect(counts.guard).toBe(1);
    expect(counts.lightning).toBe(2);
  });
});
