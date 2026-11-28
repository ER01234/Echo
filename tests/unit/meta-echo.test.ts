import { describe, expect, it } from 'vitest';
import { defaultCharacterId } from '../../src/data/characters';
import { echoConfig } from '../../src/data/echo';
import type { EchoSnapshot } from '../../src/data/echo';
import { playerLimits } from '../../src/data/player';
import { echoNames } from '../../src/data/run-end';
import { saveKeys } from '../../src/data/save';
import { combatTags } from '../../src/data/tags';
import type { ContentTag } from '../../src/data/tags';
import type { WeaponId } from '../../src/data/weapons';
import {
  addEcho,
  createEchoSnapshot,
  sanitizeEchoes,
  sanitizeEchoSnapshot,
  selectEcho,
} from '../../src/meta/echo';
import { createDefaultSave, loadSave, writeSave } from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';
import { emptyTagCounts } from '../../src/sim/tags';
import type { TagCounts } from '../../src/sim/tags';

function tags(partial: Partial<Record<ContentTag, number>> = {}): TagCounts {
  const result = emptyTagCounts();

  for (const tag of combatTags) {
    const value = partial[tag];

    if (value !== undefined) {
      result[tag] = value;
    }
  }

  return result;
}

function snapshot(overrides: Partial<EchoSnapshot> = {}): EchoSnapshot {
  return {
    character: defaultCharacterId,
    weapons: ['sparkWand'],
    upgrades: [],
    tags: tags({ lightning: 1 }),
    depthReached: 1,
    createdAt: 1000,
    name: 'ГРОЗОВОЕ ЭХО II',
    ...overrides,
  };
}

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

describe('createEchoSnapshot', () => {
  it('builds a snapshot with the documented shape', () => {
    const created = createEchoSnapshot({
      weaponIds: ['fireball'],
      upgradeIds: ['thickHide'],
      tags: tags({ fire: 3 }),
      depthIndex: 2,
      createdAt: 5000,
    });

    expect(created).toEqual({
      character: defaultCharacterId,
      weapons: ['fireball'],
      upgrades: ['thickHide'],
      tags: tags({ fire: 3 }),
      depthReached: 2,
      createdAt: 5000,
      name: `${echoNames.fire} III`,
    });
  });

  it('keeps the newest unique known weapons up to the slot limit', () => {
    const weaponIds = [
      'sparkWand',
      'sparkWand',
      'notAWeapon',
      'fireball',
      'thorns',
      'orbitBlades',
      'spiritSummon',
    ] as unknown as WeaponId[];

    const created = createEchoSnapshot({
      weaponIds,
      upgradeIds: [],
      tags: tags(),
      depthIndex: 0,
      createdAt: 1,
    });

    expect(created.weapons).toHaveLength(playerLimits.maxWeapons);
    expect(created.weapons).toEqual(['sparkWand', 'fireball', 'thorns', 'orbitBlades']);
  });

  it('drops unknown and repeated upgrade ids', () => {
    const upgradeIds = [
      'wideMagnet',
      ' wideMagnet ',
      'notAnUpgrade',
      5,
      'thickHide',
    ] as unknown as string[];

    const created = createEchoSnapshot({
      weaponIds: [],
      upgradeIds,
      tags: tags(),
      depthIndex: 0,
      createdAt: 1,
    });

    expect(created.upgrades).toEqual(['wideMagnet', 'thickHide']);
  });

  it('clamps tag counts and depth, and repairs the timestamp', () => {
    const created = createEchoSnapshot({
      weaponIds: [],
      upgradeIds: [],
      tags: tags({ fire: -2, poison: 3.9, lightning: Number.NaN, summon: 1e9, guard: 7 }),
      depthIndex: 99,
      createdAt: Number.NaN,
    });

    expect(created.tags).toEqual(
      tags({ fire: 0, poison: 3, lightning: 0, summon: echoConfig.maxTagCount, guard: 7 }),
    );
    expect(created.depthReached).toBe(11);
    expect(created.name).toBe(`${echoNames.summon} XII`);
    expect(created.createdAt).toBe(0);
  });

  it('accepts a custom character id', () => {
    const created = createEchoSnapshot({
      weaponIds: [],
      upgradeIds: [],
      tags: tags(),
      depthIndex: 0,
      createdAt: 1,
      character: 'pyromancer',
    });

    expect(created.character).toBe('pyromancer');
  });
});

describe('sanitizeEchoSnapshot', () => {
  const notSnapshots: unknown[] = [null, undefined, 'echo', 42, true, [], {}];

  it.each(notSnapshots)('rejects %p', (raw) => {
    expect(sanitizeEchoSnapshot(raw)).toBeNull();
  });

  const brokenDepths: unknown[] = [
    { depthReached: Number.NaN },
    { depthReached: '2' },
    { depthReached: null },
    { name: 'ЭХО' },
  ];

  it.each(brokenDepths)('rejects an entry without a usable depth %p', (raw) => {
    expect(sanitizeEchoSnapshot(raw)).toBeNull();
  });

  it('repairs a minimal entry and derives its name', () => {
    const echo = sanitizeEchoSnapshot({ depthReached: 2 });

    expect(echo).toEqual({
      character: defaultCharacterId,
      weapons: [],
      upgrades: [],
      tags: tags(),
      depthReached: 2,
      createdAt: 0,
      name: `${echoNames.none} III`,
    });
  });

  it('trims and truncates the stored name', () => {
    expect(sanitizeEchoSnapshot({ depthReached: 1, name: '  ИМЯ  ' })?.name).toBe('ИМЯ');

    const long = 'Я'.repeat(echoConfig.maxNameLength + 10);
    expect(sanitizeEchoSnapshot({ depthReached: 1, name: long })?.name).toHaveLength(
      echoConfig.maxNameLength,
    );
  });

  it('falls back to the generated name for a broken name', () => {
    const echo = sanitizeEchoSnapshot({
      depthReached: 1,
      name: 'bad\u0000name',
      tags: { fire: 2 },
    });

    expect(echo?.name).toBe(`${echoNames.fire} II`);
  });

  it('repairs an invalid character id', () => {
    expect(sanitizeEchoSnapshot({ depthReached: 1, character: 'bad character' })?.character).toBe(
      defaultCharacterId,
    );
    expect(sanitizeEchoSnapshot({ depthReached: 1, character: '  chronicler  ' })?.character).toBe(
      'chronicler',
    );
  });

  it('keeps known weapons and upgrades, dropping garbage', () => {
    const echo = sanitizeEchoSnapshot({
      depthReached: 1,
      weapons: ['sparkWand', 'nope', 'sparkWand', 'fireball'],
      upgrades: ['wideMagnet', 'nope', 'wideMagnet'],
    });

    expect(echo?.weapons).toEqual(['sparkWand', 'fireball']);
    expect(echo?.upgrades).toEqual(['wideMagnet']);
  });

  it('clamps a hostile depth and timestamp', () => {
    expect(sanitizeEchoSnapshot({ depthReached: 99.9 })?.depthReached).toBe(11);
    expect(sanitizeEchoSnapshot({ depthReached: -3 })?.depthReached).toBe(0);
    expect(sanitizeEchoSnapshot({ depthReached: 1, createdAt: -50 })?.createdAt).toBe(0);
    expect(sanitizeEchoSnapshot({ depthReached: 1, createdAt: 12.9 })?.createdAt).toBe(12);
  });
});

describe('sanitizeEchoes', () => {
  it('returns an empty store for anything but an array', () => {
    expect(sanitizeEchoes(null)).toEqual([]);
    expect(sanitizeEchoes({})).toEqual([]);
    expect(sanitizeEchoes('echo')).toEqual([]);
  });

  it('drops broken entries and keeps the valid ones in order', () => {
    const store = sanitizeEchoes([
      null,
      snapshot({ name: 'A', depthReached: 1 }),
      { depthReached: Number.NaN },
      snapshot({ name: 'B', depthReached: 2 }),
    ]);

    expect(store.map((echo) => echo.name)).toEqual(['A', 'B']);
  });

  it('keeps at most the shipped number of slots', () => {
    const store = sanitizeEchoes(
      Array.from({ length: echoConfig.maxSlots + 2 }, (_, index) =>
        snapshot({ name: `E${index}`, depthReached: index }),
      ),
    );

    expect(store).toHaveLength(echoConfig.maxSlots);
    expect(store.map((echo) => echo.name)).toEqual(['E0', 'E1', 'E2']);
  });
});

describe('selectEcho', () => {
  it('returns null for an empty store', () => {
    expect(selectEcho([])).toBeNull();
    expect(selectEcho(null as unknown as EchoSnapshot[])).toBeNull();
  });

  it('picks the strongest Echo by depth', () => {
    const store = [
      snapshot({ name: 'A', depthReached: 1, createdAt: 100 }),
      snapshot({ name: 'B', depthReached: 3, createdAt: 200 }),
      snapshot({ name: 'C', depthReached: 2, createdAt: 300 }),
    ];

    expect(selectEcho(store)?.name).toBe('B');
  });

  it('breaks a depth tie with the newest Echo', () => {
    const store = [
      snapshot({ name: 'A', depthReached: 3, createdAt: 100 }),
      snapshot({ name: 'B', depthReached: 3, createdAt: 300 }),
      snapshot({ name: 'C', depthReached: 3, createdAt: 200 }),
    ];

    expect(selectEcho(store)?.name).toBe('B');
  });

  it('ignores garbage entries', () => {
    const store = [
      null,
      'nope',
      snapshot({ name: 'A', depthReached: 2 }),
    ] as unknown as EchoSnapshot[];

    expect(selectEcho(store)?.name).toBe('A');
  });

  it('does not reorder or mutate the store', () => {
    const store = [
      snapshot({ name: 'A', depthReached: 1 }),
      snapshot({ name: 'B', depthReached: 3 }),
    ];
    const before = [...store];

    selectEcho(store);

    expect(store).toEqual(before);
  });
});

describe('addEcho', () => {
  it('fills the first free slot', () => {
    const first = snapshot({ name: 'A', depthReached: 1 });
    const result = addEcho([], first);

    expect(result.stored).toBe(true);
    expect(result.evicted).toBeNull();
    expect(result.echoes).toEqual([first]);
  });

  it('keeps slot order oldest first', () => {
    const a = snapshot({ name: 'A', depthReached: 1, createdAt: 100 });
    const b = snapshot({ name: 'B', depthReached: 2, createdAt: 200 });
    const c = snapshot({ name: 'C', depthReached: 3, createdAt: 300 });
    let result = addEcho([], a);
    result = addEcho(result.echoes, b);
    result = addEcho(result.echoes, c);

    expect(result.echoes.map((echo) => echo.name)).toEqual(['A', 'B', 'C']);
  });

  it('evicts the weakest Echo when the store is full', () => {
    const a = snapshot({ name: 'A', depthReached: 1, createdAt: 100 });
    const b = snapshot({ name: 'B', depthReached: 2, createdAt: 200 });
    const c = snapshot({ name: 'C', depthReached: 3, createdAt: 300 });
    const deeper = snapshot({ name: 'D', depthReached: 5, createdAt: 400 });
    const result = addEcho([a, b, c], deeper);

    expect(result.stored).toBe(true);
    expect(result.evicted).toEqual(a);
    expect(result.echoes.map((echo) => echo.name)).toEqual(['B', 'C', 'D']);
  });

  it('keeps the new Echo when it ties the weakest depth', () => {
    const a = snapshot({ name: 'A', depthReached: 2, createdAt: 100 });
    const b = snapshot({ name: 'B', depthReached: 3, createdAt: 200 });
    const c = snapshot({ name: 'C', depthReached: 3, createdAt: 300 });
    const tied = snapshot({ name: 'D', depthReached: 2, createdAt: 400 });
    const result = addEcho([a, b, c], tied);

    expect(result.stored).toBe(true);
    expect(result.evicted).toEqual(a);
    expect(result.echoes.map((echo) => echo.name)).toEqual(['B', 'C', 'D']);
  });

  it('rejects an Echo weaker than everything stored', () => {
    const store = [
      snapshot({ name: 'A', depthReached: 1, createdAt: 100 }),
      snapshot({ name: 'B', depthReached: 2, createdAt: 200 }),
      snapshot({ name: 'C', depthReached: 3, createdAt: 300 }),
    ];
    const shallow = snapshot({ name: 'D', depthReached: 0, createdAt: 400 });
    const result = addEcho(store, shallow);

    expect(result.stored).toBe(false);
    expect(result.evicted).toBeNull();
    expect(result.echoes).toEqual(store);
  });

  it('rejects a tie that is older than the weakest stored Echo', () => {
    const a = snapshot({ name: 'A', depthReached: 2, createdAt: 500 });
    const b = snapshot({ name: 'B', depthReached: 3, createdAt: 600 });
    const c = snapshot({ name: 'C', depthReached: 3, createdAt: 700 });
    const oldTie = snapshot({ name: 'D', depthReached: 2, createdAt: 100 });

    expect(addEcho([a, b, c], oldTie).stored).toBe(false);
  });

  it('sanitizes a garbage store before inserting', () => {
    const a = snapshot({ name: 'A', depthReached: 2 });
    const b = snapshot({ name: 'B', depthReached: 3 });
    const store = [null, 'nope', a] as unknown as EchoSnapshot[];
    const result = addEcho(store, b);

    expect(result.stored).toBe(true);
    expect(result.echoes.map((echo) => echo.name)).toEqual(['A', 'B']);
  });

  it('respects a smaller slot limit', () => {
    const a = snapshot({ name: 'A', depthReached: 1, createdAt: 100 });
    const b = snapshot({ name: 'B', depthReached: 2, createdAt: 200 });
    const c = snapshot({ name: 'C', depthReached: 3, createdAt: 300 });
    const result = addEcho([a, b], c, 2);

    expect(result.echoes.map((echo) => echo.name)).toEqual(['B', 'C']);
    expect(result.evicted).toEqual(a);
  });

  it('stores nothing into a zero-slot store', () => {
    const result = addEcho([], snapshot({ name: 'A' }), 0);

    expect(result.stored).toBe(false);
    expect(result.echoes).toEqual([]);
  });

  it('never mutates the input store', () => {
    const store = [snapshot({ name: 'A', depthReached: 1 })];
    const before = [...store];

    addEcho(store, snapshot({ name: 'B', depthReached: 2 }));

    expect(store).toEqual(before);
  });
});

describe('Echoes in the save layer', () => {
  it('round-trips snapshots through write and load', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();
    save.echoes = [snapshot({ name: 'СОХРАНЁННОЕ ЭХО', depthReached: 2, createdAt: 1234 })];

    expect(writeSave(storage, save)).toBe(true);

    const loaded = loadSave(storage);

    expect(loaded.source).toBe('primary');
    expect(loaded.save.echoes).toEqual(save.echoes);
  });

  it('caps a hostile store at three slots on load', () => {
    const raw = {
      schemaVersion: 2,
      meta: { shards: 0, memory: 0, purchasedNodes: [] },
      echoes: Array.from({ length: 4 }, (_, index) =>
        snapshot({ name: `E${index}`, depthReached: index }),
      ),
    };
    const loaded = loadSave(createMemoryStorage({ [saveKeys.primary]: JSON.stringify(raw) })).save;

    expect(loaded.echoes).toHaveLength(echoConfig.maxSlots);
    expect(loaded.echoes.map((echo) => echo.depthReached)).toEqual([0, 1, 2]);
  });
});
