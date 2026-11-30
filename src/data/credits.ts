import type { PaletteColor } from './palette';

/**
 * Credits screen copy (task 5.4).
 *
 * docs/02-game-design.md, section 12 puts "Credits" in the menu; the hub is
 * that menu, so it opens this screen with `I`. Every line mirrors
 * `docs/CREDITS.md`: the engine, the bundled font, the vendored sound
 * generator, the procedural art and music, and the build tooling. Sources are
 * plain text, so the screen never needs the network.
 */
export interface CreditEntry {
  /** What the credit is for. */
  readonly label: string;
  /** Asset, author and licence in one line. */
  readonly value: string;
  /** Palette key of the value text. */
  readonly color: PaletteColor;
}

export const creditsConfig = {
  title: 'ТИТРЫ',
  subtitle: 'ЛИЦЕНЗИИ И ИСТОЧНИКИ',
  footer: 'СПАСИБО ЗА ИГРУ',
  note: 'ПОЛНЫЕ ТЕКСТЫ: PUBLIC/FONTS/PRESSSTART2P-OFL.TXT И ШАПКА SRC/AUDIO/ZZFX.TS',
  hint: 'R / ESC — В ХАБ',
  entries: [
    {
      label: 'ДВИЖОК',
      value: 'PHASER 3.90.0 — MIT · PHASER.IO',
      color: 'echo',
    },
    {
      label: 'ШРИФТ',
      value: 'PRESS START 2P — OFL 1.1 · CODEMAN38',
      color: 'text',
    },
    {
      label: 'ЗВУК',
      value: 'ZZFX V1.4.0 — MIT · FRANK FORCE',
      color: 'shard',
    },
    {
      label: 'ГРАФИКА',
      value: 'ПРОЦЕДУРНЫЕ ФИГУРЫ — СВОЯ РАБОТА, CC0',
      color: 'steel',
    },
    {
      label: 'МУЗЫКА',
      value: 'ПРОЦЕДУРНЫЕ АККОРДЫ — СВОЯ РАБОТА, CC0',
      color: 'resonance',
    },
    {
      label: 'СБОРКА',
      value: 'TYPESCRIPT · VITE · VITEST — MIT',
      color: 'muted',
    },
    {
      label: 'ИГРА',
      value: 'ECHO — ТЕСТОВОЕ ЗАДАНИЕ GAMESUP42',
      color: 'heal',
    },
  ] satisfies readonly CreditEntry[],
  sizes: {
    title: 26,
    subtitle: 12,
    label: 10,
    value: 13,
    footer: 14,
    note: 10,
    hint: 11,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleX: 64,
    titleY: 42,
    subtitleX: 64,
    subtitleY: 76,
    dividerLeft: 64,
    dividerRight: 1216,
    dividerY: 108,
    panelLeft: 220,
    panelTop: 148,
    panelWidth: 840,
    panelHeight: 420,
    labelX: 260,
    valueX: 420,
    firstEntryY: 190,
    entryStep: 52,
    footerY: 610,
    noteY: 648,
    hintY: 688,
  },
} as const;

export type CreditsConfig = typeof creditsConfig;
