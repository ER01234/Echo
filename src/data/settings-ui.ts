/**
 * Copy and layout for the sound settings screen (task 5.1).
 *
 * docs/02 section 12 asks for volume controls in the menu. The hub is that menu,
 * so it opens this screen with `S`. Sizes are game pixels at 1280x720; colours
 * are picked from `palette.ts` by the scene.
 */
export const settingsConfig = {
  title: 'ЗВУК',
  subtitle: 'ГРОМКОСТЬ И ТИШИНА',
  musicLabel: 'МУЗЫКА',
  sfxLabel: 'ЭФФЕКТЫ',
  muteLabel: 'ЗВУК',
  muteOn: 'ВКЛЮЧЁН',
  muteOff: 'ВЫКЛЮЧЕН',
  backLabel: 'НАЗАД В ХАБ',
  backHint: 'R / ESC',
  hint: '↑/↓ — ВЫБОР · ←/→ — ГРОМКОСТЬ · M — ЗВУК · R/ESC — НАЗАД',
  previewLabel: 'ПРЕВЬЮ: ТЕМА РУИН — МЕНЯЙ ГРОМКОСТЬ И СЛУШАЙ',
  savedLabel: 'СОХРАНЕНО',
  saveFailedLabel: 'ХРАНИЛИЩЕ НЕДОСТУПНО — НАСТРОЙКИ НЕ СОХРАНЕНЫ',
  mutedHint: 'MUTE: ЗВУКИ И МУЗЫКА ВЫКЛЮЧЕНЫ, ГРОМКОСТИ СОХРАНЕНЫ',
  separator: ' · ',
  sizes: {
    title: 26,
    subtitle: 12,
    rowLabel: 15,
    rowValue: 14,
    button: 18,
    back: 14,
    hint: 11,
    status: 11,
    note: 10,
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
    panelLeft: 300,
    panelTop: 148,
    panelWidth: 680,
    panelHeight: 372,
    rowLeft: 340,
    rowWidth: 600,
    rowHeight: 54,
    /** Frame tops of the music, effects and mute rows. */
    rowTops: [182, 246, 310],
    labelX: 356,
    percentX: 676,
    muteValueX: 922,
    minusX: 704,
    plusX: 918,
    buttonSize: 34,
    segmentsX: 726,
    segmentWidth: 13,
    segmentGap: 4,
    segmentHeight: 16,
    backY: 392,
    backWidth: 300,
    backHeight: 44,
    hintY: 444,
    statusY: 474,
    noteY: 502,
    padding: 16,
  },
} as const;

export type SettingsConfig = typeof settingsConfig;
