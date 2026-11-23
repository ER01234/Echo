import { uiFont } from '../data/typography';

/** The part of the FontFaceSet API needed to load the UI font. */
export interface FontFaceSetLike {
  load(font: string, text?: string): Promise<unknown>;
  check(font: string, text?: string): boolean;
}

/**
 * Waits until the bundled UI font can render its sample text.
 *
 * Phaser bakes text into canvas textures when a scene is created, so the font
 * must be ready before the first scene runs; otherwise the fallback would be
 * drawn permanently. Never throws: a missing font must not block the game.
 */
export async function loadUiFont(
  fonts: FontFaceSetLike | null | undefined,
  sampleText: string = uiFont.sampleText,
): Promise<boolean> {
  if (!fonts) {
    return false;
  }

  const font = `16px "${uiFont.family}"`;

  try {
    await fonts.load(font, sampleText);
  } catch {
    return false;
  }

  return fonts.check(font, sampleText);
}
