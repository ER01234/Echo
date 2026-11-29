import { describe, expect, it } from 'vitest';
import { saveKeys } from '../../src/data/save';
import { createDefaultSave, loadSave } from '../../src/meta/save';
import type { SaveStorage } from '../../src/meta/save';
import { saveAudioSettings } from '../../src/meta/settings';

interface MemoryStorage extends SaveStorage {
  readonly values: Map<string, string>;
}

function createMemoryStorage(): MemoryStorage {
  const values = new Map<string, string>();

  return {
    values,
    read: (key) => values.get(key) ?? null,
    write: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('saveAudioSettings', () => {
  it('writes the settings through the regular save layer', () => {
    const storage = createMemoryStorage();
    const result = saveAudioSettings(storage, createDefaultSave(), {
      musicVolume: 0.3,
      sfxVolume: 0.9,
      muted: true,
    });

    expect(result.written).toBe(true);
    expect(result.save.settings).toEqual({ musicVolume: 0.3, sfxVolume: 0.9, muted: true });

    const reloaded = loadSave(storage);

    expect(reloaded.source).toBe('primary');
    expect(reloaded.save.settings).toEqual({ musicVolume: 0.3, sfxVolume: 0.9, muted: true });
  });

  it('sanitizes values before writing', () => {
    const storage = createMemoryStorage();
    const result = saveAudioSettings(storage, createDefaultSave(), {
      musicVolume: 0.33,
      sfxVolume: 4,
      muted: false,
    });

    expect(result.save.settings).toEqual({ musicVolume: 0.3, sfxVolume: 1, muted: false });
    expect(loadSave(storage).save.settings.sfxVolume).toBe(1);
  });

  it('keeps the rest of the save untouched', () => {
    const storage = createMemoryStorage();
    const save = createDefaultSave();

    save.meta.shards = 42;
    save.meta.purchasedNodes.push('sturdyBones');

    const result = saveAudioSettings(storage, save, { musicVolume: 0, sfxVolume: 0, muted: false });

    expect(result.save.meta.shards).toBe(42);
    expect(result.save.meta.purchasedNodes).toEqual(['sturdyBones']);
    expect(result.save).not.toBe(save);
  });

  it('reports an unavailable storage without throwing', () => {
    const storage: SaveStorage = {
      read: () => null,
      write: () => {
        throw new Error('quota exceeded');
      },
    };
    const result = saveAudioSettings(storage, createDefaultSave(), {
      musicVolume: 0.2,
      sfxVolume: 0.2,
      muted: false,
    });

    expect(result.written).toBe(false);
    expect(result.save.settings).toEqual({ musicVolume: 0.2, sfxVolume: 0.2, muted: false });
    expect(storage.read(saveKeys.primary)).toBeNull();
  });
});
