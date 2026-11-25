/**
 * Copy and tuning for the safe Staging Ground between biomes.
 *
 * Only one biome ships today, so the ground is the end-of-biome rest stop:
 * it heals for shards and then starts a new run. When biome 2 arrives it will
 * sit between the two without changing this screen's data shape.
 */
export const stagingConfig = {
  title: 'СТОЯНКА',
  subtitle: 'БИОМ 1 «РУИНЫ» ПРОЙДЕН',
  bossDefeated: 'КАМЕННЫЙ СТРАЖ ПОВЕРЖЕН',
  /** Shards spent on the single rest. */
  healCost: 10,
  /** Restored fraction of max HP, rounded up. */
  healFraction: 0.3,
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
  depthValue: '3 КОМНАТЫ + БОСС',
  restLabel: 'ОТДОХНУТЬ',
  restUsed: 'ОТДЫХ: ИСПОЛЬЗОВАН',
  restFull: 'HP ПОЛНОЕ',
  restNoShards: 'НЕ ХВАТАЕТ ОСКОЛКОВ',
  newRunHint: 'R — НОВЫЙ ЗАБЕГ',
  noWeapons: '—',
} as const;

export type StagingConfig = typeof stagingConfig;
