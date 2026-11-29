import { describe, expect, it } from 'vitest';
import { defaultCharacterId } from '../../src/data/characters';
import { createDefaultProgress } from '../../src/data/save';
import type { SaveData } from '../../src/data/save';
import { resolveHubSelection } from '../../src/meta/hub';
import {
  characterPrice,
  isCharacterUnlocked,
  purchaseCharacter,
  recordBossDefeat,
  unlockedCharacters,
} from '../../src/meta/progress';
import {
  createDefaultSave,
  loadSave,
  migrateSave,
  sanitizeProgress,
  writeSave,
} from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';

function saveWithMemory(memory: number): SaveData {
  const save = createDefaultSave();

  save.meta.memory = memory;

  return save;
}

function createMemoryStorage(): SaveStorage & { readonly values: Map<string, string> } {
  const values = new Map<string, string>();

  return {
    values,
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('recordBossDefeat', () => {
  it('pays one Memory and unlocks the Necromancer after the first boss', () => {
    const result = recordBossDefeat(createDefaultSave(), 'stoneGuardian');

    expect(result.memoryGained).toBe(1);
    expect(result.save.meta.memory).toBe(1);
    expect(result.save.progress.bosses).toEqual(['stoneGuardian']);
    expect(result.unlocked).toEqual(['necromancer']);
    expect(isCharacterUnlocked(result.save, 'necromancer')).toBe(true);
    expect(result.changed).toBe(true);
  });

  it('unlocks the Warden after the second boss and keeps the first unlock', () => {
    const first = recordBossDefeat(createDefaultSave(), 'stoneGuardian').save;
    const second = recordBossDefeat(first, 'mireMother');

    expect(second.save.meta.memory).toBe(2);
    expect(second.save.progress.bosses).toEqual(['stoneGuardian', 'mireMother']);
    expect(second.unlocked).toEqual(['warden']);
    expect(isCharacterUnlocked(second.save, 'necromancer')).toBe(true);
    expect(isCharacterUnlocked(second.save, 'warden')).toBe(true);
  });

  it('never pays twice for the same boss', () => {
    const first = recordBossDefeat(createDefaultSave(), 'stoneGuardian').save;
    const repeat = recordBossDefeat(first, 'stoneGuardian');

    expect(repeat.memoryGained).toBe(0);
    expect(repeat.changed).toBe(false);
    expect(repeat.save.meta.memory).toBe(1);
    expect(repeat.unlocked).toEqual([]);
  });

  it('keeps the final boss worth Memory without unlocking a character', () => {
    let save = createDefaultSave();

    for (const bossId of ['stoneGuardian', 'mireMother', 'antichronicler']) {
      save = recordBossDefeat(save, bossId).save;
    }

    expect(save.meta.memory).toBe(3);
    expect(save.progress.bosses).toHaveLength(3);
  });

  it('ignores an unknown boss id and never mutates its input', () => {
    const save = createDefaultSave();
    const before = JSON.stringify(save);
    const result = recordBossDefeat(save, 'crawler');

    expect(result.changed).toBe(false);
    expect(result.memoryGained).toBe(0);
    expect(JSON.stringify(save)).toBe(before);
  });
});

describe('purchaseCharacter', () => {
  it('refuses the Pyromancer without Memory', () => {
    const result = purchaseCharacter(createDefaultSave(), 'pyromancer');

    expect(result.purchased).toBe(false);
    expect(result.reason).toBe('not-enough-memory');
    expect(isCharacterUnlocked(result.save, 'pyromancer')).toBe(false);
  });

  it('spends exactly two Memory and unlocks the Pyromancer', () => {
    const result = purchaseCharacter(saveWithMemory(3), 'pyromancer');

    expect(result.purchased).toBe(true);
    expect(result.reason).toBe('bought');
    expect(result.save.meta.memory).toBe(1);
    expect(isCharacterUnlocked(result.save, 'pyromancer')).toBe(true);
  });

  it('does not charge twice', () => {
    const bought = purchaseCharacter(saveWithMemory(2), 'pyromancer').save;
    const repeat = purchaseCharacter(bought, 'pyromancer');

    expect(repeat.purchased).toBe(false);
    expect(repeat.reason).toBe('already-unlocked');
    expect(repeat.save.meta.memory).toBe(0);
  });

  it('does not sell boss-locked or starting characters', () => {
    const boss = purchaseCharacter(saveWithMemory(99), 'necromancer');
    const starter = purchaseCharacter(saveWithMemory(99), 'chronicler');

    expect(boss.purchased).toBe(false);
    expect(boss.reason).toBe('not-for-sale');
    expect(starter.purchased).toBe(false);
    expect(starter.reason).toBe('already-unlocked');
    expect(characterPrice('necromancer')).toBeNull();
    expect(characterPrice('pyromancer')).toBe(2);
  });
});

describe('progress sanitizing and migration', () => {
  it('always keeps the starter unlocked', () => {
    expect(sanitizeProgress(undefined).characters).toEqual([defaultCharacterId]);
    expect(sanitizeProgress({ characters: [] }).characters).toEqual([defaultCharacterId]);
  });

  it('drops unknown characters and bosses, and deduplicates', () => {
    const progress = sanitizeProgress({
      characters: ['pyromancer', 'pyromancer', 'hacker', 7],
      bosses: ['stoneGuardian', 'stoneGuardian', 'crawler', 5],
    });

    expect(progress.characters).toEqual([defaultCharacterId, 'pyromancer', 'necromancer']);
    expect(progress.bosses).toEqual(['stoneGuardian']);
  });

  it('reconciles a boss kill with the character it unlocks', () => {
    const progress = sanitizeProgress({ bosses: ['mireMother'] });

    expect(progress.characters).toContain('warden');
  });

  it('adds default progress when migrating a v3 save', () => {
    const migrated = migrateSave({
      schemaVersion: 3,
      meta: { shards: 10, memory: 1, purchasedNodes: [] },
      echoes: [],
      hub: { characterId: 'chronicler', selectedEchoAt: null, noEcho: false },
    });

    expect(migrated?.progress).toEqual(createDefaultProgress());
    expect(migrated?.meta.memory).toBe(1);
  });

  it('adds achievements, runs and the Memory rank when migrating a v4 save', () => {
    const migrated = migrateSave({
      schemaVersion: 4,
      meta: { shards: 10, memory: 2, purchasedNodes: [] },
      echoes: [],
      hub: { characterId: 'chronicler', selectedEchoAt: null, noEcho: false },
      progress: { characters: ['chronicler', 'necromancer'], bosses: ['stoneGuardian'] },
    });

    expect(migrated?.progress).toEqual({
      characters: ['chronicler', 'necromancer'],
      bosses: ['stoneGuardian'],
      achievements: [],
      runs: 0,
      memoryRanks: 0,
    });
  });

  it('keeps progress across a save round trip', () => {
    const storage = createMemoryStorage();
    const unlocked = purchaseCharacter(saveWithMemory(2), 'pyromancer').save;

    unlocked.meta.shards = 42;
    unlocked.progress.achievements = ['firstBoss', 'echoAlly'];
    unlocked.progress.runs = 7;
    unlocked.progress.memoryRanks = 1;

    expect(writeSave(storage, unlocked)).toBe(true);

    const loaded = loadSave(storage).save;

    expect(loaded.progress.characters).toContain('pyromancer');
    expect(loaded.meta.shards).toBe(42);
    expect(loaded.progress.achievements).toEqual(['firstBoss', 'echoAlly']);
    expect(loaded.progress.runs).toBe(7);
    expect(loaded.progress.memoryRanks).toBe(1);
  });
});

describe('hub selection honours unlocks', () => {
  it('falls back to the starter when the saved character is still locked', () => {
    const save = createDefaultSave();

    save.hub = { ...save.hub, characterId: 'warden' };

    expect(resolveHubSelection(save).characterId).toBe(defaultCharacterId);
  });

  it('keeps an unlocked character selected', () => {
    const save = recordBossDefeat(createDefaultSave(), 'stoneGuardian').save;

    save.hub = { ...save.hub, characterId: 'necromancer' };

    expect(resolveHubSelection(save).characterId).toBe('necromancer');
  });

  it('lists only unlocked characters for the hub', () => {
    expect(unlockedCharacters(createDefaultSave()).map((entry) => entry.id)).toEqual([
      'chronicler',
    ]);

    const save = recordBossDefeat(createDefaultSave(), 'stoneGuardian').save;
    const ids = unlockedCharacters(save).map((entry) => entry.id);

    expect(ids).toContain('chronicler');
    expect(ids).toContain('necromancer');
    expect(ids).not.toContain('warden');
  });
});
