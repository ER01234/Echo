import { echoConfig } from './echo';

/**
 * Copy and layout for the hub (task 3.6).
 *
 * docs/02 section 6: the player picks one Echo before a run, or goes without.
 * docs/02 section 12: the hub is also the menu the player returns to, so it
 * carries the currencies. Sizes are game pixels at the 1280x720 design
 * resolution; colours come from `palette.ts` in the scene.
 */
export const hubConfig = {
  title: 'ХАБ',
  subtitle: 'МЕЖДУ ЗАБЕГАМИ',
  characterLabel: 'ПЕРСОНАЖ',
  echoLabel: 'ЭХО',
  shardsLabel: 'ОСКОЛКИ',
  memoryLabel: 'ПАМЯТЬ',
  abilityLabel: 'СПОСОБНОСТЬ',
  depthLabel: 'ГЛУБИНА',
  powerLabel: 'СИЛА',
  weaponsLabel: 'ОРУЖИЕ',
  lockedLabel: 'ЗАКРЫТО',
  selectedLabel: 'ВЫБРАНО',
  /** Requirement line under a locked card. Memory characters are clickable. */
  unlockMemoryTemplate: 'ОТКРЫТЬ · {cost} ПАМЯТИ',
  unlockMemoryPoorTemplate: 'НУЖНО {cost} ПАМЯТИ',
  unlockBossTemplate: 'УБЕЙ: {name}',
  purchaseFailedTemplate: 'НЕ ХВАТАЕТ ПАМЯТИ: НУЖНО {cost}',
  purchaseDoneTemplate: '{name} ОТКРЫТ',
  saveFailedLabel: 'ХРАНИЛИЩЕ НЕДОСТУПНО — ПОКУПКА НЕ СОХРАНЕНА',
  runCharacterLabel: 'В ЗАБЕГ',
  noWeapons: '—',
  noTag: 'БЕЗ ТЕГА',
  emptySlotTitle: 'ПУСТО',
  emptySlotBody: 'СМЕРТЬ В ЗАБЕГЕ РОЖДАЕТ ЭХО',
  noneTitle: 'БЕЗ ЭХО',
  noneBody: 'ОДИН. БЕЗ СОЮЗНИКА И БЕЗ РЕЗОНАНСА.',
  noEchoHint: 'ПОКА НЕТ ЭХО — СЫГРАЙ ЗАБЕГ, ЧТОБЫ РОДИТЬ ПЕРВОЕ',
  firstNodeHint: 'ПЕРВЫЙ УЗЕЛ ДОСТУПЕН — ОТКРОЙ ДЕРЕВО [T]',
  startLabel: 'НАЧАТЬ ЗАБЕГ',
  startKey: 'ПРОБЕЛ',
  treeLabel: 'ДЕРЕВО',
  treeKey: 'T',
  archiveLabel: 'АРХИВ',
  archiveKey: 'C',
  altarLabel: 'АЛТАРЬ',
  altarKey: 'A',
  hint: 'КЛИК — ПЕРСОНАЖ · 1–4 — ЭХО · T — ДЕРЕВО · C — АРХИВ · A — АЛТАРЬ · ПРОБЕЛ — В ЗАБЕГ',
  separator: ' · ',
  /** Cells after the Echo slots hold the "no Echo" choice. */
  choiceCells: echoConfig.maxSlots + 1,
  sizes: {
    title: 26,
    subtitle: 12,
    section: 12,
    currency: 18,
    currencySmall: 12,
    cardTitle: 13,
    cardLine: 10,
    key: 12,
    body: 10,
    button: 16,
    hint: 11,
    status: 11,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleX: 64,
    titleY: 42,
    subtitleX: 64,
    subtitleY: 80,
    currencyX: 1216,
    shardY: 42,
    memoryY: 76,
    dividerLeft: 64,
    dividerRight: 1216,
    dividerY: 108,
    characterLabelY: 126,
    characterTop: 152,
    characterWidth: 276,
    characterHeight: 128,
    cardGap: 12,
    cardLeft: 64,
    padding: 16,
    echoLabelY: 296,
    echoTop: 322,
    echoHeight: 170,
    echoHintY: 506,
    firstNodeHintY: 524,
    /** Primary "start run" button. */
    buttonY: 566,
    buttonWidth: 420,
    buttonHeight: 52,
    /** Secondary row: tree, archive and altar, below the primary button. */
    secondaryY: 630,
    secondaryWidth: 240,
    secondaryHeight: 38,
    treeButtonX: 380,
    archiveButtonX: 640,
    altarButtonX: 900,
    hintY: 698,
    statusY: 674,
    /** Inner offsets inside a card, from its top edge. */
    cardTitleOffset: 34,
    cardLineOffset: 56,
    cardBodyOffset: 74,
    cardKeyOffset: 12,
    cardBadgeOffset: 12,
  },
} as const;

export type HubConfig = typeof hubConfig;
