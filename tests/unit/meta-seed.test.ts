import { describe, expect, it } from 'vitest';
import {
  createDefaultSave,
  loadSave,
  migrateSave,
  sanitizeHubState,
  writeSave,
} from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';
import {
  dailySeed,
  hashSeed,
  isSeedMode,
  nextSeedMode,
  normalizeSeed,
  seedConfig,
  utcDateKey,
} from '../../src/data/seed';
import { rememberSeedMode, resolveRunSeed, toggleSeedMode } from '../../src/meta/seed';

function createMemoryStorage(): SaveStorage {
  const values = new Map<string, string>();

  return {
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      values.set(key, value);
    },
  };
}

const day = new Date(Date.UTC(2026, 10, 29, 12, 0, 0));
const nextDay = new Date(Date.UTC(2026, 10, 30, 12, 0, 0));

describe('seed math', () => {
  it('formats the UTC calendar day', () => {
    expect(utcDateKey(day)).toBe('2026-11-29');
    expect(utcDateKey(nextDay)).toBe('2026-11-30');
    expect(utcDateKey(new Date('2026-11-30T01:30:00+03:00'))).toBe('2026-11-29');
  });

  it('falls back to the epoch for an invalid date', () => {
    expect(utcDateKey(new Date(Number.NaN))).toBe('1970-01-01');
  });

  it('hashes the same day to the same uint32', () => {
    expect(dailySeed(day)).toBe(4_246_269_362);
    expect(dailySeed(new Date(Date.UTC(2026, 10, 29, 23, 59, 59)))).toBe(4_246_269_362);
    expect(dailySeed(nextDay)).toBe(1_487_828);
    expect(dailySeed(nextDay)).not.toBe(dailySeed(day));
    expect(hashSeed('2026-11-29')).toBe(dailySeed(day));
  });

  it('normalizes broken seeds without throwing', () => {
    expect(normalizeSeed(undefined)).toBe(seedConfig.defaultSeed);
    expect(normalizeSeed('nope')).toBe(seedConfig.defaultSeed);
    expect(normalizeSeed(Number.NaN)).toBe(seedConfig.defaultSeed);
    expect(normalizeSeed(-4)).toBe(0);
    expect(normalizeSeed(12.9)).toBe(12);
    expect(normalizeSeed(Number.MAX_SAFE_INTEGER)).toBe(seedConfig.maxSeed);
  });

  it('recognizes the two saved modes', () => {
    expect(isSeedMode('default')).toBe(true);
    expect(isSeedMode('daily')).toBe(true);
    expect(isSeedMode('custom')).toBe(false);
    expect(nextSeedMode('default')).toBe('daily');
    expect(nextSeedMode('daily')).toBe('default');
  });
});

describe('run seed resolution', () => {
  it('uses the standard seed by default', () => {
    const save = createDefaultSave();

    expect(resolveRunSeed(save.hub, day)).toEqual({
      seed: seedConfig.defaultSeed,
      mode: 'default',
      dateKey: null,
    });
  });

  it('derives the daily seed from the UTC date', () => {
    const save = createDefaultSave();

    save.hub.seedMode = 'daily';

    expect(resolveRunSeed(save.hub, day)).toEqual({
      seed: 4_246_269_362,
      mode: 'daily',
      dateKey: '2026-11-29',
    });
  });

  it('treats an unknown or missing mode as standard', () => {
    expect(resolveRunSeed(null, day).mode).toBe('default');
    expect(resolveRunSeed({ seedMode: 'hacked' as never }, day).mode).toBe('default');
  });
});

describe('seed mode persistence', () => {
  it('remembers the mode without touching the rest of the hub', () => {
    const save = createDefaultSave();

    save.progress.characters.push('necromancer');
    save.hub.characterId = 'necromancer';
    save.hub.selectedEchoAt = 4242;

    const next = rememberSeedMode(save, 'daily');

    expect(next.hub.seedMode).toBe('daily');
    expect(next.hub.characterId).toBe('necromancer');
    expect(next.hub.selectedEchoAt).toBe(4242);
    expect(save.hub.seedMode).toBe('default');
  });

  it('toggles between the two modes', () => {
    const first = toggleSeedMode(createDefaultSave());

    expect(first.hub.seedMode).toBe('daily');
    expect(toggleSeedMode(first).hub.seedMode).toBe('default');
  });

  it('repairs an unknown mode in the save layer', () => {
    expect(sanitizeHubState({ seedMode: 'hacked' }).seedMode).toBe('default');
    expect(sanitizeHubState({ seedMode: 'daily' }).seedMode).toBe('daily');
  });

  it('keeps the daily mode through a reload', () => {
    const storage = createMemoryStorage();
    const save = rememberSeedMode(createDefaultSave(), 'daily');

    expect(writeSave(storage, save)).toBe(true);
    expect(loadSave(storage).save.hub.seedMode).toBe('daily');
  });

  it('adds the standard mode when migrating a v5 save', () => {
    const result = migrateSave({
      schemaVersion: 5,
      meta: { shards: 3, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: { characterId: 'chronicler', selectedEchoAt: null, noEcho: false },
      progress: {
        characters: ['chronicler'],
        bosses: [],
        achievements: [],
        runs: 2,
        memoryRanks: 1,
      },
    });

    expect(result?.hub.seedMode).toBe('default');
    expect(result?.hub.characterId).toBe('chronicler');
    expect(result?.progress.runs).toBe(2);
    expect(result?.progress.memoryRanks).toBe(1);
  });
});
