import type { ContentTag } from './tags';

/**
 * Copy and tuning for the run-end screen (task 3.2).
 *
 * The screen is the emotional peak of a run: it explains what the death or the
 * victory brought (meta shards) and animates the birth of the run's Echo. All
 * numbers live here so balance and layout can be tuned without touching the
 * scene.
 */

/** How a run ended: the player died, or the biome boss fell. */
export const runOutcomes = ['death', 'victory'] as const;

export type RunOutcome = (typeof runOutcomes)[number];

export const runEndConfig = {
  deathTitle: 'ЭХО ПОГИБЛО',
  deathSubtitle: 'НО СМЕРТЬ ОСТАВИЛА СЛЕД',
  victoryTitle: 'ЗАБЕГ ПРОЙДЕН',
  victorySubtitle: 'ШПИЛЬ ПАЛ',
  echoBornLabel: 'РОДИЛОСЬ ЭХО',
  echoSlotLabel: 'СЛОТ',
  echoOf: 'ИЗ',
  echoTooWeakLabel: 'СЛАБЕЕ СОХРАНЁННЫХ — НЕ СОХРАНЕНО',
  evictedLabel: 'ВЫТЕСНЕНО',
  statusSeparator: ' · ',
  summaryTitle: 'ЗАБЕГ',
  depthLabel: 'ГЛУБИНА',
  collectedLabel: 'СОБРАНО',
  weaponsLabel: 'ОРУЖИЕ',
  dominantTagLabel: 'ТЕГ',
  rewardTitle: 'НАГРАДА',
  rewardCollectedLabel: 'ОСКОЛКИ ЗАБЕГА',
  rewardDepthLabel: 'БОНУС ГЛУБИНЫ',
  rewardBossLabel: 'БОНУС ЗА БОССОВ',
  rewardMetaLabel: 'БОНУС ДЕРЕВА',
  rewardFirstNodeLabel: 'ПЕРВЫЙ УЗЕЛ',
  rewardTotalLabel: 'ИТОГО',
  metaTotalLabel: 'ВСЕГО ОСКОЛКОВ',
  savedLabel: 'ПРОГРЕСС СОХРАНЁН',
  saveFailedLabel: 'ХРАНИЛИЩЕ НЕДОСТУПНО — НАГРАДА НЕ СОХРАНЕНА',
  /** First-kill and achievement rewards appended to the save line. */
  memoryLabel: 'ПАМЯТЬ',
  unlockedLabel: 'ОТКРЫТ',
  achievementLabel: 'ДОСТИЖЕНИЕ',
  achievementsLabel: 'ДОСТИЖЕНИЯ',
  deathHint: 'ПРОБЕЛ — В ХАБ',
  victoryHint: 'ПРОБЕЛ — НА СТОЯНКУ · R — В ХАБ',
  noWeapons: '—',
  noTag: 'БЕЗ ТЕГА',
  depthBossVictory: 'ВСЕ КОМНАТЫ',
  depthBossFight: 'АРЕНА БОССА',
  depthRoomPrefix: 'КОМНАТА',
  depthOf: 'ИЗ',
  /**
   * Rooms of a full run: three biomes of three waves plus a boss each. Kept in
   * sync with `runStructure.totalRooms` by a test.
   */
  depthRoomsTotal: 12,
  /**
   * Meta shards for every cleared room of the run (docs/02 section 8: shards
   * are earned for kills, depth and bosses).
   */
  shardsPerRoom: 5,
  /** Meta shards for each defeated biome boss. */
  bossBonus: 100,
  /** Echo birth animation, milliseconds and pixels. */
  animation: {
    particleCount: 26,
    particleRadius: 3,
    startRadius: 340,
    particleDelayMs: 16,
    convergeMs: 900,
    flashMs: 260,
    echoFadeMs: 420,
    appearDelayMs: 1030,
    nameDelayMs: 1350,
    orbitDelayMs: 1250,
    orbitRadius: 62,
    orbitSpeed: 0.7,
    pulseMs: 900,
    echoRingRadius: 54,
    echoInnerRadius: 34,
    echoCoreRadius: 12,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    titleY: 82,
    subtitleY: 124,
    echoY: 250,
    bornLabelY: 350,
    nameY: 376,
    panelTop: 430,
    panelTitleOffset: 22,
    panelWidth: 520,
    panelHeight: 200,
    panelGap: 40,
    rowTop: 30,
    rowHeight: 34,
    /** Rows get tighter when one or two bonus lines are added. */
    bonusRowShrink: 6,
    weaponsLineGap: 22,
    weaponsLineSpacing: 6,
    savedY: 654,
    hintY: 690,
  },
} as const;

export type RunEndConfig = typeof runEndConfig;

/** Echo names by dominant tag; `none` covers a build without tagged picks. */
export const echoNames = {
  none: 'БЕЗЫМЯННОЕ ЭХО',
  fire: 'ПЛАМЕННОЕ ЭХО',
  poison: 'ЯДОВИТОЕ ЭХО',
  lightning: 'ГРОЗОВОЕ ЭХО',
  summon: 'ЗОВУЩЕЕ ЭХО',
  guard: 'КАМЕННОЕ ЭХО',
} as const satisfies Record<ContentTag | 'none', string>;

/** Roman numerals for the run depth (docs/02 section 6: depth index 0..9). */
export const depthNumerals = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;
