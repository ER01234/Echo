import type { SaveStorage } from './save';

/** The tiny slice of the Web Storage API the save layer needs. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    // Disabled cookies and private modes can make the property itself throw.
    return null;
  }
}

/**
 * Wrap browser storage for the save layer.
 *
 * The storage is resolved on every call instead of at import time: a browser
 * that denies storage must not take the boot screen down with it. `resolve` is
 * injectable so tests can pass a plain object and never touch the DOM.
 */
export function createLocalStorageSaveStorage(
  resolve: () => StorageLike | null = browserStorage,
): SaveStorage {
  return {
    read(key) {
      try {
        return resolve()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    write(key, value) {
      const storage = resolve();

      if (!storage) {
        throw new Error('Browser storage is not available');
      }

      storage.setItem(key, value);
    },
  };
}
