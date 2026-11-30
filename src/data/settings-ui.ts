/**
 * Copy and layout for the settings screen (tasks 5.1 and 5.2).
 *
 * docs/02 section 12 asks for volume controls in the menu. The hub is that menu,
 * so it opens this screen with `S`; task 5.2 added the screen-shake and
 * damage-number switches on the same page. Sizes are game pixels at 1280x720;
 * colours are picked from `palette.ts` by the scene.
 */
export const settingsConfig = {
  title: 'НАСТРОЙКИ',
  subtitle: 'ЗВУК, ТРЯСКА И ЧИСЛА',
  musicLabel: 'МУЗЫКА',
  sfxLabel: 'ЭФФЕКТЫ',
  muteLabel: 'ЗВУК',
  muteOn: 'ВКЛЮЧЁН',
  muteOff: 'ВЫКЛЮЧЕН',
  shakeLabel: 'ТРЯСКА ЭКРАНА',
  damageNumbersLabel: 'ЧИСЛА УРОНА',
  toggleOn: 'ВКЛЮЧЕНО',
  toggleOff: 'ВЫКЛЮЧЕНО',
  backLabel: 'НАЗАД В ХАБ',
  backHint: 'R / ESC',
  hint: '↑/↓ — ВЫБОР · ←/→ — ИЗМЕНИТЬ · M — ЗВУК · R/ESC — НАЗАД',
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
    panelHeight: 512,
    rowLeft: 340,
    rowWidth: 600,
    rowHeight: 54,
    /** Frame tops: music, effects, mute, screen shake, damage numbers. */
    rowTops: [182, 246, 310, 374, 438],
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
    backY: 520,
    backWidth: 300,
    backHeight: 44,
    hintY: 566,
    statusY: 596,
    noteY: 624,
    padding: 16,
  },
} as const;

export type SettingsConfig = typeof settingsConfig;
