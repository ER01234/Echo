/**
 * Copy, layout and prices for the Altar (task 3.8).
 *
 * docs/02 section 6: a spare Echo can be fed to the Altar for shards. The task
 * only says "for shards", so the price is an explicit, data-driven rule:
 * depth plus the build the snapshot carries. The screen is 1280x720; colours
 * come from `palette.ts` in the scene.
 */
export const altarValue = {
  /** Any Echo is worth at least this much, even a depth-0 memory. */
  base: 5,
  /** Deeper runs leave a stronger memory (docs/02: power grows with depth). */
  perDepth: 10,
  perWeapon: 2,
  perUpgrade: 1,
} as const;

export const altarConfig = {
  title: 'АЛТАРЬ',
  subtitle: 'РАСПАД ЭХО НА ОСКОЛКИ',
  slotsLabel: 'ВАШИ ЭХО',
  shardsLabel: 'ОСКОЛКИ',
  depthLabel: 'ГЛУБИНА',
  powerLabel: 'СИЛА',
  weaponsLabel: 'ОРУЖИЕ',
  upgradesLabel: 'УЛУЧШЕНИЯ',
  tagLabel: 'ТЕГ',
  valueLabel: 'ЦЕНА',
  emptyTitle: 'ПУСТО',
  emptyBody: 'СМЕРТЬ В ЗАБЕГЕ РОЖДАЕТ ЭХО',
  meltLabel: 'РАСПЛАВИТЬ',
  confirmLabel: 'ЕЩЁ РАЗ — РАСПЛАВИТЬ',
  confirmHint: 'ПОВТОРИТЕ, ЧТОБЫ ПОДТВЕРДИТЬ',
  meltedMessage: 'РАСПЛАВЛЕНО',
  emptySlotMessage: 'ЭТОТ СЛОТ ПУСТ',
  missingMessage: 'ЭХО НЕ НАЙДЕНО',
  storageFailedMessage: 'ХРАНИЛИЩЕ НЕДОСТУПНО — ЭХО НЕ РАСПЛАВЛЕНО',
  formula: `ЦЕНА = ${altarValue.base} + ${altarValue.perDepth} × ГЛУБИНА + ${altarValue.perWeapon} × ОРУЖИЕ + ${altarValue.perUpgrade} × УЛУЧШЕНИЕ`,
  warning: 'РАСПЛАВ НЕОБРАТИМ: ЭХО ИСЧЕЗНЕТ ИЗ ХРАНИЛИЩА',
  hint: 'КЛИК ИЛИ 1–3 — ВЫБРАТЬ · ПОВТОРНЫЙ КЛИК — РАСПЛАВИТЬ · R — В ХАБ',
  separator: ' · ',
  noWeapons: '—',
  noTag: 'БЕЗ ТЕГА',
  /** The second press stays armed this long, then the card cools down. */
  confirmTimeoutMs: 4000,
  value: altarValue,
  sizes: {
    title: 26,
    subtitle: 12,
    section: 12,
    shards: 18,
    cardTitle: 13,
    cardLine: 10,
    cardTag: 10,
    cardValue: 16,
    cardAction: 10,
    hint: 11,
    message: 12,
    formula: 10,
    warning: 10,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleX: 64,
    titleY: 42,
    subtitleX: 64,
    subtitleY: 80,
    shardsX: 1216,
    shardsY: 42,
    dividerLeft: 64,
    dividerRight: 1216,
    dividerY: 108,
    slotsLabelY: 132,
    cardLeft: 106,
    cardTop: 158,
    cardWidth: 340,
    cardHeight: 250,
    cardGap: 24,
    padding: 18,
    /** Inner offsets inside a card, from its top edge. */
    cardKeyOffset: 12,
    cardTitleOffset: 40,
    cardLineOffset: 70,
    cardWeaponsOffset: 92,
    cardUpgradesOffset: 144,
    cardTagOffset: 164,
    cardValueOffset: 186,
    cardActionOffset: 232,
    formulaY: 446,
    warningY: 482,
    hintY: 656,
    messageY: 690,
  },
} as const;

export type AltarConfig = typeof altarConfig;
export type AltarValue = typeof altarValue;
