import { describe, expect, it } from 'vitest';
import { defaultCharacterId } from '../../src/data/characters';
import type { EchoSnapshot } from '../../src/data/echo';
import { createDefaultHubState, saveLimits } from '../../src/data/save';
import type { SaveData, SaveHubState } from '../../src/data/save';
import { echoValue, meltEcho } from '../../src/meta/altar';
import { resolveHubSelection } from '../../src/meta/hub';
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

const echoA = snapshot({ name: 'ГРОЗОВОЕ ЭХО II', depthReached: 1, createdAt: 100 });
const echoB = snapshot({
  name: 'КАМЕННОЕ ЭХО IV',
  weapons: ['sparkWand', 'fireball', 'orbitBlades'],
  upgrades: ['sturdyBones', 'quickSteps'],
  depthReached: 3,
  createdAt: 200,
});

describe('echoValue', () => {
  it('pays the base, the depth and the build', () => {
    expect(echoValue(snapshot())).toBe(5 + 20 + 2);
    expect(
      echoValue(
        snapshot({
          depthReached: 3,
          weapons: ['sparkWand', 'fireball', 'orbitBlades'],
          upgrades: ['vitality', 'swiftness'],
        }),
      ),
    ).toBe(5 + 30 + 6 + 2);
  });

  it('pays the base for an empty depth-0 memory', () => {
    expect(echoValue(snapshot({ depthReached: 0, weapons: [], upgrades: [] }))).toBe(5);
  });

  it('clamps depth to the twelve shipped levels', () => {
    expect(echoValue(snapshot({ depthReached: 99, weapons: [], upgrades: [] }))).toBe(5 + 110);
  });

  it('clamps weapons and upgrades like the save layer does', () => {
    const echo = snapshot({
      depthReached: 99,
      weapons: Array.from({ length: 8 }, () => 'sparkWand') as unknown as EchoSnapshot['weapons'],
      upgrades: Array.from({ length: 40 }, (_, index) => `upgrade-${index}`),
    });

    expect(echoValue(echo)).toBe(5 + 110 + 8 + 32);
  });

  it('turns garbage into the base price instead of NaN', () => {
    expect(echoValue({} as EchoSnapshot)).toBe(5);
    expect(
      echoValue(
        snapshot({
          depthReached: Number.NaN,
          weapons: 'broken' as unknown as EchoSnapshot['weapons'],
          upgrades: null as unknown as EchoSnapshot['upgrades'],
        }),
      ),
    ).toBe(5);
    expect(echoValue(snapshot({ depthReached: -5 }))).toBeGreaterThanOrEqual(5);
  });

  it('always returns a positive whole number', () => {
    for (const echo of [echoA, echoB, snapshot({ depthReached: 0, weapons: [], upgrades: [] })]) {
      const value = echoValue(echo);

      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });
});

describe('meltEcho', () => {
  it('removes exactly the requested Echo and adds its value to the shards', () => {
    const save = saveWith([echoA, echoB]);

    save.meta.shards = 10;

    const result = meltEcho(save, echoB.createdAt);

    expect(result.state).toBe('melted');
    expect(result.melted).toEqual(echoB);
    expect(result.value).toBe(echoValue(echoB));
    expect(result.save.echoes).toEqual([echoA]);
    expect(result.save.meta.shards).toBe(10 + result.value);
  });

  it('never mutates the input document', () => {
    const save = saveWith([echoA, echoB], { selectedEchoAt: echoB.createdAt });

    save.meta.shards = 42;

    const before = JSON.parse(JSON.stringify(save)) as SaveData;

    meltEcho(save, echoB.createdAt);

    expect(save).toEqual(before);
  });

  it('returns fresh containers for the changed document', () => {
    const save = saveWith([echoA, echoB]);
    const result = meltEcho(save, echoA.createdAt);

    expect(result.save).not.toBe(save);
    expect(result.save.meta).not.toBe(save.meta);
    expect(result.save.echoes).not.toBe(save.echoes);
    expect(result.save.hub).not.toBe(save.hub);
  });

  it('clears the hub pick when the selected Echo melts and falls back to the strongest', () => {
    const save = saveWith([echoA, echoB], { selectedEchoAt: echoB.createdAt });
    const next = meltEcho(save, echoB.createdAt).save;

    expect(next.hub.selectedEchoAt).toBeNull();
    expect(next.hub.noEcho).toBe(false);
    expect(resolveHubSelection(next).echo).toEqual(echoA);
  });

  it('keeps a pick that points at a different Echo', () => {
    const save = saveWith([echoA, echoB], { selectedEchoAt: echoB.createdAt });
    const next = meltEcho(save, echoA.createdAt).save;

    expect(next.hub.selectedEchoAt).toBe(echoB.createdAt);
    expect(resolveHubSelection(next).echo).toEqual(echoB);
  });

  it('keeps a deliberate "no Echo" choice', () => {
    const save = saveWith([echoA, echoB], { noEcho: true });
    const next = meltEcho(save, echoA.createdAt).save;

    expect(next.hub.noEcho).toBe(true);
    expect(next.hub.selectedEchoAt).toBeNull();
  });

  it('can melt the last Echo, leaving an empty store and no pick', () => {
    const save = saveWith([echoA], { selectedEchoAt: echoA.createdAt });
    const result = meltEcho(save, echoA.createdAt);

    expect(result.state).toBe('melted');
    expect(result.save.echoes).toEqual([]);
    expect(result.save.hub.selectedEchoAt).toBeNull();
    expect(resolveHubSelection(result.save).echo).toBeNull();
    expect(result.save.hub.characterId).toBe(defaultCharacterId);
  });

  it('changes nothing for a timestamp that is not stored', () => {
    const save = saveWith([echoA]);

    save.meta.shards = 7;

    const result = meltEcho(save, 999_999);

    expect(result.state).toBe('missing');
    expect(result.melted).toBeNull();
    expect(result.value).toBe(0);
    expect(result.save).toBe(save);
    expect(result.save.meta.shards).toBe(7);
    expect(result.save.echoes).toEqual([echoA]);
  });

  it('removes only the first match of a duplicated timestamp', () => {
    const twin = snapshot({ createdAt: echoA.createdAt, name: 'ДРУГОЕ ЭХО II' });
    const save = saveWith([echoA, twin]);
    const result = meltEcho(save, echoA.createdAt);

    expect(result.save.echoes).toEqual([twin]);
  });

  it('drops garbage entries while melting a valid one', () => {
    const save = saveWith([null as unknown as EchoSnapshot, echoA]);
    const result = meltEcho(save, echoA.createdAt);

    expect(result.state).toBe('melted');
    expect(result.save.echoes).toEqual([]);
  });

  it('clamps the wallet at the save limit', () => {
    const save = saveWith([echoA]);

    save.meta.shards = saveLimits.maxCurrency - 1;

    const result = meltEcho(save, echoA.createdAt);

    expect(result.save.meta.shards).toBe(saveLimits.maxCurrency);
  });

  it('keeps the other meta progress untouched', () => {
    const save = saveWith([echoA]);

    save.meta.memory = 12;
    save.meta.purchasedNodes = ['sturdyBones'];

    const next = meltEcho(save, echoA.createdAt).save;

    expect(next.meta.memory).toBe(12);
    expect(next.meta.purchasedNodes).toEqual(['sturdyBones']);
  });

  it('survives storage: the melted Echo stays gone and the shards stay paid', () => {
    const storage = createMemoryStorage();
    const save = saveWith([echoA, echoB]);
    const result = meltEcho(save, echoA.createdAt);

    expect(writeSave(storage, result.save)).toBe(true);

    const loaded = loadSave(storage).save;

    expect(loaded.echoes).toEqual([echoB]);
    expect(loaded.meta.shards).toBe(result.value);
    expect(resolveHubSelection(loaded).echo).toEqual(echoB);
  });
});
