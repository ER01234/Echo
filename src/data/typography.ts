/**
 * Typography settings for every Phaser text object.
 *
 * The font is bundled locally in `public/fonts` under the SIL Open Font License
 * (see `docs/CREDITS.md`). The monospace fallback keeps text readable while the
 * font loads, and if the font file is ever missing.
 */
export const uiFont = {
  /** Family name declared in the `@font-face` rule in `index.html`. */
  family: 'Press Start 2P',
  /** CSS font stack passed to Phaser text styles. */
  stack: '"Press Start 2P", monospace',
  /** Text sizes in pixels. */
  sizes: {
    title: 72,
    prompt: 26,
    subtitle: 20,
    hud: 18,
    debug: 14,
  },
  /** Latin and Cyrillic characters that must be present before the game boots. */
  sampleText: 'ECHO Нажмите, чтобы начать',
} as const;

export type UiFont = typeof uiFont;
