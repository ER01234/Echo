import { describe, expect, it } from 'vitest';
import {
  achievementDefinitions,
  achievementIds,
  achievementList,
  isAchievementId,
} from '../../src/data/achievements';
import { archiveConfig } from '../../src/data/archive';
import { gameConfig } from '../../src/data/game-config';
import { upgradesOfKind } from '../../src/data/upgrades';
import type { WeaponId } from '../../src/data/weapons';
import type { RunSummary } from '../../src/meta/achievements';
import { recordAchievements, unlockedAchievements } from '../../src/meta/achievements';
import { createDefaultSave, sanitizeProgress } from '../../src/meta/save';

function emptySummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    roomIndex: 0,
    bossesDefeated: 0,
    victory: false,
    weaponIds: [],
    upgradeIds: [],
    shards: 0,
    withEcho: false,
    resonance: false,
    ...overrides,
  };
}

function unlockedIds(summary: RunSummary, countRun = false): string[] {
  return recordAchievements(createDefaultSave(), summary, { countRun }).unlocked.map(
    (entry) => entry.id,
  );
}

const fourWeapons: readonly WeaponId[] = ['sparkWand', 'fireball', 'thorns', 'orbitBlades'];
const twoMutations = upgradesOfKind('mutation')
  .slice(0, 2)
  .map((entry) => entry.id);

describe('achievement registry', () => {
  it('ships exactly ten achievements keyed by their own id', () => {
    expect(achievementIds).toHaveLength(10);
    expect(achievementList).toHaveLength(10);

    for (const id of achievementIds) {
      expect(achievementDefinitions[id].id).toBe(id);
    }
  });

  it('gives every card a unique name, a description and a Memory reward', () => {
    const names = achievementList.map((entry) => entry.name);

    expect(new Set(names).size).toBe(names.length);

    for (const entry of achievementList) {
      expect(entry.name.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
      expect(entry.memory).toBeGreaterThan(0);
    }
  });

  it('recognises only registry ids', () => {
    expect(isAchievementId('firstBoss')).toBe(true);
    expect(isAchievementId('unknown')).toBe(false);
    expect(isAchievementId(42)).toBe(false);
    expect(isAchievementId(null)).toBe(false);
  });

  it('keeps every condition threshold positive', () => {
    for (const entry of achievementList) {
      const condition = entry.condition;

      if ('count' in condition) {
        expect(condition.count).toBeGreaterThan(0);
      }

      if (condition.kind === 'roomReached') {
        expect(condition.roomIndex).toBeGreaterThan(0);
      }
    }
  });
});

describe('recordAchievements', () => {
  it('pays one Memory for the first finished run', () => {
    const result = recordAchievements(createDefaultSave(), emptySummary(), { countRun: true });

    expect(result.unlocked.map((entry) => entry.id)).toEqual(['firstStep']);
    expect(result.memoryGained).toBe(1);
    expect(result.save.meta.memory).toBe(1);
    expect(result.save.progress.runs).toBe(1);
    expect(result.changed).toBe(true);
  });

  it('does not count a run at a Staging Ground checkpoint', () => {
    const result = recordAchievements(createDefaultSave(), emptySummary(), { countRun: false });

    expect(result.unlocked).toEqual([]);
    expect(result.save.progress.runs).toBe(0);
  });

  it.each<[string, RunSummary]>([
    ['firstBoss', emptySummary({ bossesDefeated: 1 })],
    ['deepRoots', emptySummary({ roomIndex: 4 })],
    ['spireFalls', emptySummary({ victory: true })],
    ['fullArsenal', emptySummary({ weaponIds: fourWeapons })],
    ['builtDifferent', emptySummary({ upgradeIds: Array.from({ length: 10 }, () => 'power') })],
    ['doubleMutation', emptySummary({ upgradeIds: twoMutations })],
    ['echoAlly', emptySummary({ withEcho: true })],
    ['resonance', emptySummary({ resonance: true })],
    ['treasureHunter', emptySummary({ shards: 150 })],
  ])('unlocks %s from the matching run fact', (id, summary) => {
    expect(unlockedIds(summary)).toEqual([id]);
  });

  it('unlocks the whole archive from one strong run', () => {
    const result = recordAchievements(
      createDefaultSave(),
      emptySummary({
        roomIndex: 11,
        bossesDefeated: 3,
        victory: true,
        weaponIds: fourWeapons,
        upgradeIds: [
          ...upgradesOfKind('passive')
            .slice(0, 10)
            .map((entry) => entry.id),
          ...twoMutations,
        ],
        shards: 200,
        withEcho: true,
        resonance: true,
      }),
      { countRun: true },
    );

    expect(result.unlocked).toHaveLength(10);
    expect(result.memoryGained).toBe(10);
    expect(result.save.meta.memory).toBe(10);
    expect(result.save.progress.achievements).toHaveLength(10);
  });

  it('never pays the same achievement twice', () => {
    const first = recordAchievements(createDefaultSave(), emptySummary({ bossesDefeated: 1 }));
    const repeat = recordAchievements(first.save, emptySummary({ bossesDefeated: 1 }));

    expect(repeat.unlocked).toEqual([]);
    expect(repeat.memoryGained).toBe(0);
    expect(repeat.changed).toBe(false);
    expect(repeat.save.meta.memory).toBe(1);
  });

  it('keeps unknown ids out when sanitizing a hostile save', () => {
    const progress = sanitizeProgress({
      achievements: ['firstBoss', 'firstBoss', 'hacked', 3],
      runs: 4.8,
      memoryRanks: 99,
    });

    expect(progress.achievements).toEqual(['firstBoss']);
    expect(progress.runs).toBe(4);
    expect(progress.memoryRanks).toBe(3);
  });

  it('lists owned achievements in registry order', () => {
    const save = recordAchievements(
      createDefaultSave(),
      emptySummary({ bossesDefeated: 1, victory: true }),
    ).save;

    expect(unlockedAchievements(save).map((entry) => entry.id)).toEqual([
      'firstBoss',
      'spireFalls',
    ]);
  });
});

describe('archive layout', () => {
  it('has copy for every part of the screen', () => {
    const texts = [
      archiveConfig.title,
      archiveConfig.subtitle,
      archiveConfig.memoryLabel,
      archiveConfig.counterTemplate,
      archiveConfig.unlockedLabel,
      archiveConfig.lockedLabel,
      archiveConfig.rewardLabel,
      archiveConfig.memoryRankTemplate,
      archiveConfig.memoryCostTemplate,
      archiveConfig.memoryEffectTemplate,
      archiveConfig.memoryMaxLabel,
      archiveConfig.memoryPoorTemplate,
      archiveConfig.memoryBoughtTemplate,
      archiveConfig.saveFailedLabel,
      archiveConfig.hint,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('fits five card rows and the Memory row inside the canvas', () => {
    const layout = archiveConfig.layout;
    const rowStep = layout.cardHeight + layout.cardRowGap;
    const lastBottom = layout.cardTop + 4 * rowStep + layout.cardHeight;

    expect(layout.cardLeft + layout.cardWidth).toBeLessThan(layout.cardRight);
    expect(layout.cardRight + layout.cardWidth).toBeLessThanOrEqual(gameConfig.width);
    expect(lastBottom).toBeLessThan(layout.memoryY - 8);
    expect(layout.memoryY).toBeLessThan(layout.statusY);
    expect(layout.statusY).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(gameConfig.height);
  });
});
