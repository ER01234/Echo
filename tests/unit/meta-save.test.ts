import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultHubState,
  createDefaultProgress,
  saveDefaults,
  saveKeys,
  saveLimits,
  saveSchemaVersion,
} from '../../src/data/save';
import type { SaveData } from '../../src/data/save';
import { createDefaultAudioSettings } from '../../src/data/settings';
import { createDefaultEffectsSettings } from '../../src/data/effect-settings';
import { createDefaultTutorialProgress } from '../../src/data/tutorial';
import {
  createDefaultSave,
  loadSave,
  migrateSave,
  resetSave,
  runMigrations,
  sanitizeHubState,
  sanitizeSave,
  saveMigrations,
  saveSources,
  writeSave,
} from '../../src/meta/save';
import type { SaveMigration, SaveStorage } from '../../src/meta/save';
import { createLocalStorageSaveStorage } from '../../src/meta/storage';
import type { StorageLike } from '../../src/meta/storage';

interface MemoryStorage extends SaveStorage {
  readonly values: Map<string, string>;
}

function createMemoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));

  return {
    values,
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      values.set(key, value);
    },
  };
}

function saveWithMeta(meta: unknown): Record<string, unknown> {
  return { schemaVersion: saveSchemaVersion, meta };
}

function recordStep(
  save: Readonly<Record<string, unknown>>,
  step: number,
): Record<string, unknown> {
  const previous = save.steps;
  const steps = Array.isArray(previous) ? (previous as number[]) : [];

  return { ...save, steps: [...steps, step] };
}

const migrationChainToThree: SaveMigration[] = [
  { from: 1, to: 2, migrate: (save) => recordStep(save, 2) },
  { from: 2, to: 3, migrate: (save) => recordStep(save, 3) },
];

describe('save schema data', () => {
  it('pins the current schema version and two distinct slots', () => {
    expect(saveSchemaVersion).toBe(9);
    expect(saveKeys.primary).not.toBe(saveKeys.backup);
    expect(saveSources).toEqual(['primary', 'backup', 'default']);
    expect(saveDefaults).toEqual({ shards: 0, memory: 0 });
  });

  it('keeps limits above the content that already exists', () => {
    expect(saveLimits.maxCurrency).toBeGreaterThan(1_000);
    expect(saveLimits.maxNodes).toBeGreaterThanOrEqual(20);
    expect(saveLimits.maxNodeIdLength).toBeGreaterThan(0);
    expect(saveLimits.maxRawLength).toBeGreaterThan(1_024);
    expect(saveLimits.maxMigrationSteps).toBeGreaterThan(0);
    expect(saveLimits.maxProgressAchievements).toBeGreaterThanOrEqual(10);
    expect(saveLimits.maxMemoryRanks).toBeGreaterThan(0);
  });

  it('creates a fresh default document on every call', () => {
    const first = createDefaultSave();

    expect(first).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 0, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });

    first.meta.shards = 5;
    first.meta.purchasedNodes.push('power1');

    const second = createDefaultSave();

    expect(second.meta.shards).toBe(0);
    expect(second.meta.purchasedNodes).toEqual([]);
  });
});

describe('sanitizeSave', () => {
  it('keeps a valid document intact', () => {
    const save = sanitizeSave({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 120, memory: 3, purchasedNodes: ['power1', 'vitality'] },
    });

    expect(save).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 120, memory: 3, purchasedNodes: ['power1', 'vitality'] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });
  });

  it('always stamps the current schema version', () => {
    expect(sanitizeSave({ meta: {} }).schemaVersion).toBe(saveSchemaVersion);
    expect(sanitizeSave({ schemaVersion: 0, meta: {} }).schemaVersion).toBe(saveSchemaVersion);
  });

  it('returns a new object instead of passing the input through', () => {
    const raw = saveWithMeta({ shards: 0, memory: 0, purchasedNodes: [] });
    const save = sanitizeSave(raw);

    expect(save).not.toBe(raw);
    expect(save.meta).not.toBe(raw.meta);
  });

  const invalidDocuments: unknown[] = [null, undefined, 'save', 42, true, [], [{ shards: 1 }]];

  it.each(invalidDocuments)('falls back to a default document for %p', (raw) => {
    expect(sanitizeSave(raw)).toEqual(createDefaultSave());
  });

  const brokenMeta: Array<[string, unknown]> = [
    ['missing meta', {}],
    ['non-object meta', { meta: 'garbage' }],
    ['array meta', { meta: [1, 2] }],
    ['null meta', { meta: null }],
  ];

  it.each(brokenMeta)('repairs %s', (_label, raw) => {
    expect(sanitizeSave(raw).meta).toEqual({ shards: 0, memory: 0, purchasedNodes: [] });
  });

  const invalidCurrencies: Array<[string, unknown, number]> = [
    ['negative', -5, 0],
    ['fractional', 12.7, 12],
    ['NaN', Number.NaN, 0],
    ['Infinity', Number.POSITIVE_INFINITY, 0],
    ['string', '500', 0],
    ['null', null, 0],
    ['object', { amount: 5 }, 0],
    ['huge', 1e12, saveLimits.maxCurrency],
  ];

  it.each(invalidCurrencies)('sanitizes a %s currency', (_label, value, expected) => {
    const save = sanitizeSave(saveWithMeta({ shards: value, memory: value }));

    expect(save.meta.shards).toBe(expected);
    expect(save.meta.memory).toBe(expected);
  });

  it('drops node ids that are not usable content keys', () => {
    const tooLong = 'x'.repeat(saveLimits.maxNodeIdLength + 1);
    const save = sanitizeSave(
      saveWithMeta({
        purchasedNodes: ['  power1  ', 'power1', 7, '', '   ', tooLong, 'bad\u0000id', null],
      }),
    );

    expect(save.meta.purchasedNodes).toEqual(['power1']);
  });

  it('keeps a node id of exactly the maximum length', () => {
    const id = 'n'.repeat(saveLimits.maxNodeIdLength);

    expect(sanitizeSave(saveWithMeta({ purchasedNodes: [id] })).meta.purchasedNodes).toEqual([id]);
  });

  it('keeps at most the node limit', () => {
    const ids = Array.from({ length: saveLimits.maxNodes + 25 }, (_, index) => `node${index}`);
    const save = sanitizeSave(saveWithMeta({ purchasedNodes: ids }));

    expect(save.meta.purchasedNodes).toHaveLength(saveLimits.maxNodes);
    expect(save.meta.purchasedNodes[0]).toBe('node0');
  });

  it('ignores a non-array node list', () => {
    expect(sanitizeSave(saveWithMeta({ purchasedNodes: 'power1' })).meta.purchasedNodes).toEqual(
      [],
    );
  });

  it('drops unknown keys instead of passing them through', () => {
    const save = sanitizeSave({
      schemaVersion: saveSchemaVersion,
      hacker: true,
      meta: { shards: 1, evil: 2, purchasedNodes: [] },
    });

    expect(Object.keys(save).sort()).toEqual([
      'echoes',
      'effects',
      'hub',
      'meta',
      'progress',
      'schemaVersion',
      'settings',
      'tutorial',
    ]);
    expect(Object.keys(save.meta).sort()).toEqual(['memory', 'purchasedNodes', 'shards']);
    expect(Object.keys(save.hub).sort()).toEqual([
      'characterId',
      'noEcho',
      'seedMode',
      'selectedEchoAt',
    ]);
  });

  it('never reads inherited fields', () => {
    const raw = Object.create({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 999, memory: 5, purchasedNodes: ['ghost'] },
    }) as Record<string, unknown>;

    expect(sanitizeSave(raw)).toEqual(createDefaultSave());
  });

  it('resists __proto__ pollution from stored JSON', () => {
    const raw = JSON.parse(
      '{"schemaVersion":1,"__proto__":{"polluted":true},"meta":{"shards":5,"__proto__":{"hacked":true}}}',
    ) as Record<string, unknown>;
    const save = sanitizeSave(raw);

    expect(save.meta.shards).toBe(5);
    expect(Object.getPrototypeOf(save)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(save.meta)).toBe(Object.prototype);
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(Object.prototype).not.toHaveProperty('hacked');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('sanitizeHubState', () => {
  it('keeps a valid selection', () => {
    const hub = sanitizeHubState({ characterId: 'chronicler', selectedEchoAt: 1234 });

    expect(hub).toEqual({
      characterId: 'chronicler',
      selectedEchoAt: 1234,
      noEcho: false,
      seedMode: 'default',
    });
  });

  it('falls back to the starting character for unknown or locked ids', () => {
    expect(sanitizeHubState({ characterId: 'hacker' }).characterId).toBe('chronicler');
    expect(sanitizeHubState({ characterId: 'pyromancer' }).characterId).toBe('chronicler');
    expect(sanitizeHubState({ characterId: 42 }).characterId).toBe('chronicler');
  });

  it('drops a deliberately ignored Echo timestamp once noEcho is set', () => {
    const hub = sanitizeHubState({ selectedEchoAt: 999, noEcho: true });

    expect(hub.selectedEchoAt).toBeNull();
    expect(hub.noEcho).toBe(true);
  });

  const brokenTimestamps: unknown[] = [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '123', null];
  it.each(brokenTimestamps)('rejects the Echo timestamp %p', (value) => {
    expect(sanitizeHubState({ selectedEchoAt: value }).selectedEchoAt).toBeNull();
  });

  it('treats only a real true as "no Echo"', () => {
    expect(sanitizeHubState({ noEcho: 1 }).noEcho).toBe(false);
    expect(sanitizeHubState({ noEcho: 'yes' }).noEcho).toBe(false);
  });

  it('ignores unknown keys and inherited fields', () => {
    const raw = Object.assign(Object.create({ characterId: 'warden' }), {
      characterId: 'chronicler',
      selectedEchoAt: 5,
      extra: 'x',
    }) as Record<string, unknown>;
    const hub = sanitizeHubState(raw);

    expect(hub).toEqual({
      characterId: 'chronicler',
      selectedEchoAt: 5,
      noEcho: false,
      seedMode: 'default',
    });
  });

  it('repairs a non-object hub state', () => {
    expect(sanitizeHubState(null)).toEqual(createDefaultHubState());
    expect(sanitizeHubState([1, 2])).toEqual(createDefaultHubState());
    expect(sanitizeHubState('hub')).toEqual(createDefaultHubState());
  });

  it('round-trips the selection through the save slots', () => {
    const storage = createMemoryStorage();

    expect(writeSave(storage, sanitizeSave({}))).toBe(true);
    expect(loadSave(storage).save.hub).toEqual(createDefaultHubState());
  });
});

describe('loadSave', () => {
  it('falls back to a default document on an empty storage', () => {
    const result = loadSave(createMemoryStorage());

    expect(result.source).toBe('default');
    expect(result.save).toEqual(createDefaultSave());
  });

  it('round-trips a written save through the primary slot', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();
    save.meta.shards = 77;
    save.meta.memory = 2;
    save.meta.purchasedNodes = ['power1', 'vitality'];

    expect(writeSave(storage, save)).toBe(true);

    const result = loadSave(storage);

    expect(result.source).toBe('primary');
    expect(result.save).toEqual(save);
  });

  const corruptDocuments = [
    '42',
    'null',
    '"save"',
    '[]',
    'true',
    '{}',
    '{"meta":{"shards":5}}',
    '{"schemaVersion":"1","meta":{}}',
    '{"schemaVersion":1.5,"meta":{}}',
    '{"schemaVersion":-1,"meta":{}}',
    '{"schemaVersion":null,"meta":{}}',
    '{not json',
  ];

  it.each(corruptDocuments)('rejects the stored document %s', (raw) => {
    const result = loadSave(createMemoryStorage({ [saveKeys.primary]: raw }));

    expect(result.source).toBe('default');
    expect(result.save).toEqual(createDefaultSave());
  });

  it('uses the backup when the primary is corrupt', () => {
    const backup = createDefaultSave();
    backup.meta.shards = 9;
    backup.meta.purchasedNodes = ['vitality'];

    const result = loadSave(
      createMemoryStorage({
        [saveKeys.primary]: '{not json',
        [saveKeys.backup]: JSON.stringify(backup),
      }),
    );

    expect(result.source).toBe('backup');
    expect(result.save).toEqual(backup);
  });

  it('falls back to defaults when both slots are corrupt', () => {
    const result = loadSave(
      createMemoryStorage({ [saveKeys.primary]: 'nope', [saveKeys.backup]: 'also nope' }),
    );

    expect(result.source).toBe('default');
    expect(result.save).toEqual(createDefaultSave());
  });

  it('rejects a save written by a newer schema and recovers from the backup', () => {
    const storage = createMemoryStorage({
      [saveKeys.primary]: JSON.stringify({
        schemaVersion: saveSchemaVersion + 1,
        meta: { shards: 999, memory: 0, purchasedNodes: [] },
      }),
      [saveKeys.backup]: JSON.stringify({
        ...createDefaultSave(),
        meta: { shards: 4, memory: 0, purchasedNodes: [] },
      }),
    });
    const result = loadSave(storage);

    expect(result.source).toBe('backup');
    expect(result.save.meta.shards).toBe(4);
  });

  it('rejects oversized payloads before parsing them', () => {
    const parseSpy = vi.spyOn(JSON, 'parse');

    try {
      const result = loadSave(
        createMemoryStorage({ [saveKeys.primary]: 'x'.repeat(saveLimits.maxRawLength + 1) }),
      );

      expect(parseSpy).not.toHaveBeenCalled();
      expect(result.source).toBe('default');
    } finally {
      parseSpy.mockRestore();
    }
  });

  it('repairs garbage fields instead of dropping the whole save', () => {
    const result = loadSave(
      createMemoryStorage({
        [saveKeys.primary]: JSON.stringify(
          saveWithMeta({ shards: -50, memory: 'lots', purchasedNodes: ['power1', 5, 'power1'] }),
        ),
      }),
    );

    expect(result.source).toBe('primary');
    expect(result.save).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 0, memory: 0, purchasedNodes: ['power1'] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });
  });

  it('does not pollute prototypes through the load path', () => {
    const result = loadSave(
      createMemoryStorage({
        [saveKeys.primary]:
          '{"schemaVersion":1,"__proto__":{"polluted":true},"meta":{"shards":3,"__proto__":{"hacked":true}}}',
      }),
    );

    expect(result.source).toBe('primary');
    expect(result.save.meta.shards).toBe(3);
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(Object.prototype).not.toHaveProperty('hacked');
  });

  it('never throws when reading storage fails', () => {
    const storage: SaveStorage = {
      read: () => {
        throw new Error('denied');
      },
      write: () => {
        // Not used by this test.
      },
    };

    expect(() => loadSave(storage)).not.toThrow();
    expect(loadSave(storage).source).toBe('default');
  });

  it('ignores non-string values returned by a broken adapter', () => {
    const storage: SaveStorage = {
      read: () => 7 as unknown as string,
      write: () => {
        // Not used by this test.
      },
    };

    expect(loadSave(storage).source).toBe('default');
  });
});

describe('resetSave', () => {
  it('overwrites both slots with a fresh document', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();

    save.meta.shards = 500;
    save.meta.memory = 7;
    save.meta.purchasedNodes = ['sturdyBones'];
    save.tutorial.seen.push('controls', 'danger');
    expect(writeSave(storage, save)).toBe(true);

    expect(resetSave(storage)).toBe(true);
    expect(loadSave(storage)).toEqual({ save: createDefaultSave(), source: 'primary' });
    expect(JSON.parse(storage.values.get(saveKeys.primary) ?? 'null')).toEqual(createDefaultSave());
    expect(JSON.parse(storage.values.get(saveKeys.backup) ?? 'null')).toEqual(createDefaultSave());
  });

  it('reports a failed reset instead of pretending the profile is gone', () => {
    const storage: SaveStorage = {
      read: () => null,
      write: () => {
        throw new Error('quota exceeded');
      },
    };

    expect(resetSave(storage)).toBe(false);
  });
});

describe('writeSave', () => {
  it('mirrors the payload into both slots', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();
    save.meta.shards = 11;

    expect(writeSave(storage, save)).toBe(true);

    const primary = storage.values.get(saveKeys.primary);

    expect(primary).toBeDefined();
    expect(primary).toBe(storage.values.get(saveKeys.backup));
  });

  it('sanitizes the document on the way out', () => {
    const storage = createMemoryStorage();
    const garbage = {
      schemaVersion: saveSchemaVersion,
      meta: { shards: -5, memory: 'x', purchasedNodes: [1, 'keep'] },
    } as unknown as SaveData;

    expect(writeSave(storage, garbage)).toBe(true);

    const stored = JSON.parse(storage.values.get(saveKeys.primary) ?? 'null') as unknown;

    expect(stored).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 0, memory: 0, purchasedNodes: ['keep'] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });
  });

  it('returns false when the primary write fails', () => {
    const storage: SaveStorage = {
      read: () => null,
      write: () => {
        throw new Error('quota exceeded');
      },
    };

    expect(writeSave(storage, createDefaultSave())).toBe(false);
  });

  it('keeps the save readable when only the backup write fails', () => {
    const values = new Map<string, string>();
    const storage: SaveStorage = {
      read: (key) => values.get(key) ?? null,
      write: (key, value) => {
        if (key === saveKeys.backup) {
          throw new Error('backup denied');
        }

        values.set(key, value);
      },
    };
    const save = createDefaultSave();
    save.meta.shards = 6;

    expect(writeSave(storage, save)).toBe(true);
    expect(loadSave(storage).save.meta.shards).toBe(6);
  });
});

describe('migrations', () => {
  it('ships every migration step up to the current schema', () => {
    expect(saveMigrations).toHaveLength(8);
    expect(saveMigrations[0].from).toBe(1);
    expect(saveMigrations[0].to).toBe(2);
    expect(saveMigrations[1].from).toBe(2);
    expect(saveMigrations[1].to).toBe(3);
    expect(saveMigrations[2].from).toBe(3);
    expect(saveMigrations[2].to).toBe(4);
    expect(saveMigrations[3].from).toBe(4);
    expect(saveMigrations[3].to).toBe(5);
    expect(saveMigrations[4].from).toBe(5);
    expect(saveMigrations[4].to).toBe(6);
    expect(saveMigrations[5].from).toBe(6);
    expect(saveMigrations[5].to).toBe(7);
    expect(saveMigrations[6].from).toBe(7);
    expect(saveMigrations[6].to).toBe(8);
    expect(saveMigrations[7].from).toBe(8);
    expect(saveMigrations[7].to).toBe(9);
    expect(saveMigrations[7].to).toBe(saveSchemaVersion);
  });

  it('migrates a v1 save by adding Echo slots, a default hub and unlock progress', () => {
    const storage = createMemoryStorage({
      [saveKeys.primary]: JSON.stringify({
        schemaVersion: 1,
        meta: { shards: 24, memory: 1, purchasedNodes: ['power1'] },
      }),
    });

    const result = loadSave(storage);

    expect(result.source).toBe('primary');
    expect(result.save).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 24, memory: 1, purchasedNodes: ['power1'] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });
  });

  it('adds the hub state when migrating a v2 save', () => {
    const result = migrateSave({
      schemaVersion: 2,
      meta: { shards: 7, memory: 0, purchasedNodes: [] },
      echoes: [],
    });

    expect(result?.schemaVersion).toBe(saveSchemaVersion);
    expect(result?.meta.shards).toBe(7);
    expect(result?.hub).toEqual(createDefaultHubState());
    expect(result?.progress).toEqual(createDefaultProgress());
  });

  it('adds default audio settings when migrating a v6 save', () => {
    const result = migrateSave({
      schemaVersion: 6,
      meta: { shards: 4, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
    });

    expect(result?.schemaVersion).toBe(saveSchemaVersion);
    expect(result?.meta.shards).toBe(4);
    expect(result?.settings).toEqual(createDefaultAudioSettings());
    expect(result?.effects).toEqual(createDefaultEffectsSettings());
  });

  it('adds default effect switches when migrating a v7 save', () => {
    const result = migrateSave({
      schemaVersion: 7,
      meta: { shards: 2, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
    });

    expect(result?.schemaVersion).toBe(saveSchemaVersion);
    expect(result?.effects).toEqual(createDefaultEffectsSettings());
  });

  it('adds default tutorial progress when migrating a v8 save', () => {
    const result = migrateSave({
      schemaVersion: 8,
      meta: { shards: 3, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
    });

    expect(result?.schemaVersion).toBe(saveSchemaVersion);
    expect(result?.meta.shards).toBe(3);
    expect(result?.tutorial).toEqual(createDefaultTutorialProgress());
  });

  it('keeps stored effect switches through a load', () => {
    const result = sanitizeSave({
      schemaVersion: saveSchemaVersion,
      effects: { screenShake: false, damageNumbers: true },
    });

    expect(result.effects).toEqual({ screenShake: false, damageNumbers: true });
  });

  it('keeps stored tutorial hints through a load', () => {
    const result = sanitizeSave({
      schemaVersion: saveSchemaVersion,
      tutorial: { seen: ['controls', 'danger'] },
    });

    expect(result.tutorial).toEqual({ seen: ['controls', 'danger'] });
  });

  it('keeps stored audio settings through a load', () => {
    const result = sanitizeSave({
      schemaVersion: saveSchemaVersion,
      settings: { musicVolume: 0.2, sfxVolume: 0.9, muted: true },
    });

    expect(result.settings).toEqual({ musicVolume: 0.2, sfxVolume: 0.9, muted: true });
  });

  it('leaves a current-version document untouched', () => {
    const raw = { schemaVersion: saveSchemaVersion, meta: { shards: 3 } };

    expect(runMigrations(raw)).toEqual(raw);
  });

  const notDocuments: unknown[] = [null, undefined, 'save', 42, true, [], [{ schemaVersion: 1 }]];

  it.each(notDocuments)('rejects %p', (raw) => {
    expect(runMigrations(raw)).toBeNull();
  });

  const badVersions: Array<[string, unknown]> = [
    ['missing', {}],
    ['string', { schemaVersion: '1' }],
    ['fractional', { schemaVersion: 1.5 }],
    ['negative', { schemaVersion: -1 }],
    ['null', { schemaVersion: null }],
  ];

  it.each(badVersions)('rejects a %s schema version', (_label, raw) => {
    expect(runMigrations(raw, [], saveSchemaVersion)).toBeNull();
  });

  it('rejects a version from the future', () => {
    expect(runMigrations({ schemaVersion: saveSchemaVersion + 1 })).toBeNull();
    expect(migrateSave({ schemaVersion: saveSchemaVersion + 1 })).toBeNull();
  });

  it('applies the chain in order and stamps each version', () => {
    const result = runMigrations(
      { schemaVersion: 1, meta: { shards: 1 } },
      migrationChainToThree,
      3,
    );

    expect(result).not.toBeNull();
    expect(result?.schemaVersion).toBe(3);
    expect(result?.steps).toEqual([2, 3]);
    expect(result?.meta).toEqual({ shards: 1 });
  });

  it('requires a contiguous chain', () => {
    const gap = [migrationChainToThree[0]];

    expect(runMigrations({ schemaVersion: 1 }, gap, 3)).toBeNull();
  });

  it('rejects a step that does not move forward', () => {
    const broken: SaveMigration[] = [{ from: 1, to: 1, migrate: (save) => ({ ...save }) }];

    expect(runMigrations({ schemaVersion: 1 }, broken, 2)).toBeNull();
  });

  it('rejects a step that returns a non-object', () => {
    const broken: SaveMigration[] = [
      { from: 1, to: 2, migrate: () => 'nope' as unknown as Record<string, unknown> },
    ];

    expect(runMigrations({ schemaVersion: 1 }, broken, 2)).toBeNull();
  });

  it('stops a chain longer than the step guard', () => {
    const longChain: SaveMigration[] = Array.from(
      { length: saveLimits.maxMigrationSteps + 4 },
      (_, index) => ({
        from: index + 1,
        to: index + 2,
        migrate: (save) => ({ ...save }),
      }),
    );
    const allowed = longChain.slice(0, saveLimits.maxMigrationSteps);

    expect(runMigrations({ schemaVersion: 1 }, longChain, longChain.length + 1)).toBeNull();
    expect(runMigrations({ schemaVersion: 1 }, allowed, allowed.length + 1)).not.toBeNull();
  });

  it('upgrades a legacy document through the load path', () => {
    const legacyStep: SaveMigration = {
      from: 0,
      to: 1,
      migrate: (save) => ({
        meta: {
          shards: typeof save.shards === 'number' ? save.shards : 0,
          memory: 0,
          purchasedNodes: [],
        },
      }),
    };
    const storage = createMemoryStorage({
      [saveKeys.primary]: JSON.stringify({ schemaVersion: 0, shards: 12 }),
    });
    const result = loadSave(storage, [...saveMigrations, legacyStep]);

    expect(result.source).toBe('primary');
    expect(result.save).toEqual({
      schemaVersion: saveSchemaVersion,
      meta: { shards: 12, memory: 0, purchasedNodes: [] },
      echoes: [],
      hub: createDefaultHubState(),
      progress: createDefaultProgress(),
      settings: createDefaultAudioSettings(),
      effects: createDefaultEffectsSettings(),
      tutorial: createDefaultTutorialProgress(),
    });
  });

  it('rejects a legacy document when no migration exists', () => {
    const storage = createMemoryStorage({
      [saveKeys.primary]: JSON.stringify({ schemaVersion: 0, shards: 12 }),
    });

    expect(loadSave(storage).source).toBe('default');
  });

  it('sanitizes the migrated document', () => {
    expect(migrateSave({ schemaVersion: saveSchemaVersion, meta: { shards: -1 } })).toEqual(
      createDefaultSave(),
    );
  });
});

describe('browser storage adapter', () => {
  it('reads and writes through an injected storage', () => {
    const values = new Map<string, string>();
    const webStorage: StorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
    };
    const storage = createLocalStorageSaveStorage(() => webStorage);
    const save = createDefaultSave();
    save.meta.shards = 42;

    expect(writeSave(storage, save)).toBe(true);
    expect(loadSave(storage).save.meta.shards).toBe(42);
    expect(values.get(saveKeys.primary)).toBeDefined();
  });

  it('works without a browser storage', () => {
    const storage = createLocalStorageSaveStorage();

    expect(storage.read(saveKeys.primary)).toBeNull();
    expect(() => storage.write(saveKeys.primary, 'x')).toThrow();
    expect(writeSave(storage, createDefaultSave())).toBe(false);
  });

  it('survives a resolver that throws', () => {
    const storage = createLocalStorageSaveStorage(() => {
      throw new Error('access denied');
    });

    expect(storage.read(saveKeys.primary)).toBeNull();
    expect(() => storage.write(saveKeys.primary, 'x')).toThrow();
  });

  it('survives a storage whose getItem throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        // Not used by this test.
      },
    };
    const storage = createLocalStorageSaveStorage(() => broken);

    expect(storage.read(saveKeys.primary)).toBeNull();
    expect(loadSave(storage).source).toBe('default');
  });
});

describe('meta layer boundaries', () => {
  const metaDir = join(process.cwd(), 'src/meta');
  const metaSources = readdirSync(metaDir)
    .filter((file) => file.endsWith('.ts'))
    .sort();

  it('ships exactly the expected modules', () => {
    expect(metaSources).toEqual([
      'achievements.ts',
      'altar.ts',
      'echo-preview.ts',
      'echo.ts',
      'hub.ts',
      'memory.ts',
      'progress.ts',
      'reward.ts',
      'save.ts',
      'seed.ts',
      'settings.ts',
      'storage.ts',
      'tree.ts',
      'tutorial.ts',
    ]);
  });

  it('keeps the pure meta modules free of storage, DOM and clock access', () => {
    const forbidden: Array<{ pattern: RegExp; reason: string }> = [
      { pattern: /\blocalStorage\b/, reason: 'touches storage' },
      { pattern: /\bwindow\./, reason: 'touches the DOM' },
      { pattern: /\bdocument\./, reason: 'touches the DOM' },
      { pattern: /Date\.now/, reason: 'reads the clock' },
      { pattern: /performance\.now/, reason: 'reads the clock' },
      { pattern: /\bfetch\(/, reason: 'does network I/O' },
    ];

    for (const file of metaSources.filter((name) => name !== 'storage.ts')) {
      const source = readFileSync(join(metaDir, file), 'utf8');

      for (const { pattern, reason } of forbidden) {
        expect(pattern.test(source), `${file} ${reason}`).toBe(false);
      }
    }
  });

  it('confines browser storage to storage.ts', () => {
    for (const file of metaSources) {
      const source = readFileSync(join(metaDir, file), 'utf8');
      const mentionsStorage = /\blocalStorage\b/.test(source);

      expect(mentionsStorage, `${file} mentions localStorage`).toBe(file === 'storage.ts');
    }
  });
});
