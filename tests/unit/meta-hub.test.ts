import { describe, expect, it } from 'vitest';
import { defaultCharacterId } from '../../src/data/characters';
import type { EchoSnapshot } from '../../src/data/echo';
import { createDefaultHubState } from '../../src/data/save';
import type { SaveData, SaveHubState } from '../../src/data/save';
import { rememberHubSelection, resolveHubSelection } from '../../src/meta/hub';
import { createDefaultSave, loadSave, writeSave } from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';
import { emptyTagCounts } from '../../src/sim/tags';

function snapshot(overrides: Partial<EchoSnapshot> = {}): EchoSnapshot {
  return {
    character: defaultCharacterId,
    weapons: ['sparkWand'],
    upgrades: [],
    tags: emptyTagCounts(),
    depthReached: 2,
    createdAt: 1000,
    name: 'ПЛАМЕННОЕ ЭХО III',
    ...overrides,
  };
}

function saveWith(echoes: readonly EchoSnapshot[], hub: Partial<SaveHubState> = {}): SaveData {
  const save = createDefaultSave();

  save.echoes = [...echoes];
  save.hub = { ...createDefaultHubState(), ...hub };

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

// Two memories of different strength; "A" is the weaker one.
const echoA = snapshot({ name: 'ГРОЗОВОЕ ЭХО II', depthReached: 1, createdAt: 100 });
const echoB = snapshot({ name: 'КАМЕННОЕ ЭХО IV', depthReached: 3, createdAt: 200 });

describe('resolveHubSelection', () => {
  it('starts without an Echo on a fresh save', () => {
    expect(resolveHubSelection(createDefaultSave())).toEqual({
      characterId: defaultCharacterId,
      echo: null,
    });
  });

  it('uses the saved Echo even when a stronger one is stored', () => {
    const save = saveWith([echoB, echoA], { selectedEchoAt: echoA.createdAt });

    expect(resolveHubSelection(save).echo).toEqual(echoA);
  });

  it('falls back to the strongest stored Echo when nothing is picked yet', () => {
    const save = saveWith([echoA, echoB]);

    expect(resolveHubSelection(save).echo).toEqual(echoB);
  });

  it('falls back to the strongest Echo when the saved pick was evicted', () => {
    const save = saveWith([echoB], { selectedEchoAt: echoA.createdAt });

    expect(resolveHubSelection(save).echo).toEqual(echoB);
  });

  it('honours a deliberate "no Echo" choice', () => {
    const save = saveWith([echoA, echoB], { noEcho: true, selectedEchoAt: echoB.createdAt });

    expect(resolveHubSelection(save).echo).toBeNull();
  });

  it('keeps the starting character for unknown or locked ids', () => {
    const save = saveWith([], { characterId: 'hacker' as unknown as SaveHubState['characterId'] });

    expect(resolveHubSelection(save).characterId).toBe(defaultCharacterId);
    expect(resolveHubSelection(saveWith([], { characterId: 'warden' })).characterId).toBe(
      defaultCharacterId,
    );
  });

  it('does not mutate the save', () => {
    const save = saveWith([echoA, echoB], { selectedEchoAt: echoA.createdAt });
    const before = JSON.parse(JSON.stringify(save)) as SaveData;

    resolveHubSelection(save);

    expect(save).toEqual(before);
  });

  it('survives a save with a missing hub block', () => {
    const save = { ...createDefaultSave(), hub: undefined } as unknown as SaveData;

    expect(resolveHubSelection(save).characterId).toBe(defaultCharacterId);
    expect(resolveHubSelection(save).echo).toBeNull();
  });
});

describe('rememberHubSelection', () => {
  it('stores the character and the chosen Echo', () => {
    const next = rememberHubSelection(createDefaultSave(), {
      characterId: defaultCharacterId,
      echoCreatedAt: 4242,
    });

    expect(next.hub).toEqual({
      characterId: defaultCharacterId,
      selectedEchoAt: 4242,
      noEcho: false,
      seedMode: 'default',
    });
  });

  it('does not lose the seed mode when a run starts', () => {
    const save = createDefaultSave();

    save.hub.seedMode = 'daily';

    const next = rememberHubSelection(save, {
      characterId: defaultCharacterId,
      echoCreatedAt: null,
    });

    expect(next.hub.seedMode).toBe('daily');
  });

  it('stores "no Echo" as a deliberate choice', () => {
    const next = rememberHubSelection(saveWith([echoA]), {
      characterId: defaultCharacterId,
      echoCreatedAt: null,
    });

    expect(next.hub.noEcho).toBe(true);
    expect(next.hub.selectedEchoAt).toBeNull();
  });

  it('returns a new document and never mutates the input', () => {
    const save = saveWith([echoA]);
    const before = JSON.parse(JSON.stringify(save)) as SaveData;
    const next = rememberHubSelection(save, {
      characterId: defaultCharacterId,
      echoCreatedAt: echoA.createdAt,
    });

    expect(save).toEqual(before);
    expect(next).not.toBe(save);
    expect(next.hub).not.toBe(save.hub);
  });

  it('keeps currencies and Echoes untouched', () => {
    const save = saveWith([echoA, echoB]);
    save.meta.shards = 77;
    const next = rememberHubSelection(save, {
      characterId: defaultCharacterId,
      echoCreatedAt: echoB.createdAt,
    });

    expect(next.meta.shards).toBe(77);
    expect(next.echoes).toEqual([echoA, echoB]);
  });

  it('lets the save layer repair a character that cannot be played', () => {
    const storage = createMemoryStorage();
    const save = rememberHubSelection(createDefaultSave(), {
      characterId: 'pyromancer',
      echoCreatedAt: null,
    });

    expect(writeSave(storage, save)).toBe(true);
    expect(loadSave(storage).save.hub.characterId).toBe(defaultCharacterId);
  });
});

describe('hub selection through a reload', () => {
  it('brings back the exact Echo that was picked', () => {
    const storage = createMemoryStorage();

    expect(
      writeSave(
        storage,
        rememberHubSelection(saveWith([echoA, echoB]), {
          characterId: defaultCharacterId,
          echoCreatedAt: echoA.createdAt,
        }),
      ),
    ).toBe(true);

    const loaded = loadSave(storage).save;

    expect(resolveHubSelection(loaded).echo).toEqual(echoA);
  });

  it('keeps a "no Echo" choice after a reload instead of pre-selecting one', () => {
    const storage = createMemoryStorage();

    expect(
      writeSave(
        storage,
        rememberHubSelection(saveWith([echoA, echoB]), {
          characterId: defaultCharacterId,
          echoCreatedAt: null,
        }),
      ),
    ).toBe(true);

    const loaded = loadSave(storage).save;

    expect(loaded.hub.noEcho).toBe(true);
    expect(resolveHubSelection(loaded).echo).toBeNull();
  });

  it('drops the pick when that Echo was evicted from the store', () => {
    const storage = createMemoryStorage();

    expect(
      writeSave(
        storage,
        rememberHubSelection(saveWith([echoA, echoB]), {
          characterId: defaultCharacterId,
          echoCreatedAt: echoA.createdAt,
        }),
      ),
    ).toBe(true);

    const later = loadSave(storage).save;

    later.echoes = [echoB];
    expect(resolveHubSelection(later).echo).toEqual(echoB);
  });
});
