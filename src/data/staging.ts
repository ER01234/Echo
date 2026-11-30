/**
 * Copy and tuning for the safe Staging Ground between biomes.
 *
 * The ground appears after every biome boss. With two biomes it sits between
 * them and offers a continuation into the next biome; after the final boss it
 * is the end-of-run rest stop. All copy lives here, the scene only fills the
 * templates.
 */
export const stagingConfig = {
  title: 'СТОЯНКА',
  /** Filled with the cleared biome number and name. */
  biomeClearedTemplate: 'БИОМ {index} «{name}» ПРОЙДЕН',
  /** Filled with the defeated boss title. */
  bossDefeatedTemplate: '{name} ПОВЕРЖЕН',
  /** Reward line after the first kill of a boss. */
  memoryLabel: 'ПАМЯТЬ',
  unlockedLabel: 'ОТКРЫТ',
  achievementsLabel: 'ДОСТИЖЕНИЯ',
  separator: ' · ',
  /** Shards spent on the single rest. */
  healCost: 10,
  /** Restored fraction of max HP, rounded up. */
  healFraction: 0.25,
  /** Never restore less than this, even on a tiny health pool. */
  minHeal: 1,
  /** Summary panel size in game pixels. */
  panelWidth: 560,
  panelHeight: 200,
  /** Top edge of the summary panel; leaves room for the campfire above. */
  panelTop: 310,
  /** Gap between the weapons label and the wrapped weapon list. */
  weaponsLineGap: 22,
  weaponsLineSpacing: 6,
  /** Campfire centre, game pixels. */
  campfireY: 258,
  hpLabel: 'HP',
  shardsLabel: 'ОСКОЛКИ',
  shardsCostLabel: 'ОСКОЛКОВ',
  weaponsLabel: 'ОРУЖИЕ',
  depthLabel: 'ГЛУБИНА',
  /** Appended to the biome room count, e.g. "3 КОМНАТЫ + БОСС". */
  depthRoomsSuffix: 'КОМНАТЫ + БОСС',
  restLabel: 'ОТДОХНУТЬ',
  restUsed: 'ОТДЫХ: ИСПОЛЬЗОВАН',
  restFull: 'HP ПОЛНОЕ',
  restNoShards: 'НЕ ХВАТАЕТ ОСКОЛКОВ',
  /** Shown when the Blood Pact mutation blocks normal healing. */
  restBlocked: 'КРОВАВЫЙ ДОГОВОР: ОТДЫХ НЕ ЛЕЧИТ',
  /** Filled with the next biome number and name. */
  continueHintTemplate: 'ПРОБЕЛ — В БИОМ {index} «{name}»',
  continueHintFallback: 'ПРОБЕЛ — ДАЛЬШЕ',
  /** Exit hint on the final stop. */
  newRunHint: 'R — В ХАБ',
  /** Exit hint between biomes: leaving abandons the run. */
  abandonHint: 'R — В ХАБ · БРОСИТЬ ЗАБЕГ',
  noWeapons: '—',
} as const;

export type StagingConfig = typeof stagingConfig;
