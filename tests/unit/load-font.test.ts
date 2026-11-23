import { describe, expect, it, vi } from 'vitest';
import { uiFont } from '../../src/data/typography';
import { loadUiFont } from '../../src/render/load-font';
import type { FontFaceSetLike } from '../../src/render/load-font';

function createFonts(options: { loaded?: boolean; reject?: boolean } = {}) {
  const load = vi.fn<(font: string, text?: string) => Promise<unknown>>(async () => {
    if (options.reject) {
      throw new Error('network error');
    }
    return [];
  });
  const check = vi.fn<(font: string, text?: string) => boolean>(() => options.loaded ?? true);
  const fonts: FontFaceSetLike = { load, check };

  return { fonts, load, check };
}

describe('loadUiFont', () => {
  it('waits for the font and confirms the glyphs are usable', async () => {
    const { fonts, load, check } = createFonts();

    await expect(loadUiFont(fonts)).resolves.toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]?.[0]).toContain(uiFont.family);
    expect(load.mock.calls[0]?.[1]).toBe(uiFont.sampleText);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('returns false when the loaded font cannot render the sample', async () => {
    const { fonts } = createFonts({ loaded: false });

    await expect(loadUiFont(fonts)).resolves.toBe(false);
  });

  it('returns false when the browser rejects the load', async () => {
    const { fonts, check } = createFonts({ reject: true });

    await expect(loadUiFont(fonts)).resolves.toBe(false);
    expect(check).not.toHaveBeenCalled();
  });

  it('returns false when the FontFaceSet is unavailable', async () => {
    await expect(loadUiFont(undefined)).resolves.toBe(false);
    await expect(loadUiFont(null)).resolves.toBe(false);
  });
});
