/**
 * Copy and layout for the Memory archive (task 4.6).
 *
 * The archive lists all ten achievements, shows which are earned, and offers
 * the repeatable Memory rank. Sizes are game pixels at 1280x720; colours come
 * from `palette.ts` in the scene.
 */
export const archiveConfig = {
  title: 'АРХИВ ПАМЯТИ',
  subtitle: 'СЛЕДЫ ПРОШЛЫХ ЗАБЕГОВ',
  memoryLabel: 'ПАМЯТЬ',
  counterTemplate: 'ОТКРЫТО {done} ИЗ {total}',
  unlockedLabel: 'ОТКРЫТО',
  lockedLabel: 'ЗАКРЫТО',
  rewardLabel: '+1 ПАМЯТЬ',
  memoryRankTemplate: 'РАНГ {rank}/{max}',
  memoryCostTemplate: '{cost} ПАМЯТИ',
  memoryEffectTemplate: '+{power} СИЛЫ ЭХО',
  memoryMaxLabel: 'ПАМЯТЬ УГЛУБЛЕНА ДО ПРЕДЕЛА',
  memoryPoorTemplate: 'НУЖНО {cost} ПАМЯТИ',
  memoryBoughtTemplate: 'ПАМЯТЬ УГЛУБЛЕНА · +{power} СИЛЫ ЭХО',
  saveFailedLabel: 'ХРАНИЛИЩЕ НЕДОСТУПНО — ПОКУПКА НЕ СОХРАНЕНА',
  hint: 'M — УГЛУБИТЬ ПАМЯТЬ · R / ESC — В ХАБ',
  separator: ' · ',
  sizes: {
    title: 26,
    subtitle: 12,
    currency: 16,
    counter: 12,
    cardName: 13,
    cardBody: 10,
    cardBadge: 10,
    footer: 13,
    hint: 11,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleX: 64,
    titleY: 42,
    subtitleX: 64,
    subtitleY: 76,
    currencyX: 1216,
    currencyY: 42,
    counterX: 64,
    counterY: 106,
    cardLeft: 56,
    cardRight: 664,
    cardTop: 136,
    cardWidth: 560,
    cardHeight: 88,
    cardRowGap: 12,
    padding: 18,
    numberOffset: 18,
    nameX: 52,
    nameY: 14,
    bodyY: 38,
    badgeY: 14,
    rewardY: 52,
    memoryY: 650,
    statusY: 676,
    hintY: 702,
  },
} as const;

export type ArchiveConfig = typeof archiveConfig;
