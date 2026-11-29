/**
 * HUD copy and layout (task 1.6).
 *
 * Sizes are in game pixels at the 1280x720 design resolution; Phaser's FIT
 * scaling takes care of the rest. Text and colours themselves come from
 * `typography.ts` and `palette.ts`.
 */
export const hud = {
  hpLabel: 'HP',
  shardsLabel: 'ОСКОЛКИ',
  /** Distance from the screen edges, pixels. */
  margin: 24,
  /** HP bar width, pixels. */
  barWidth: 180,
  /** HP bar height, pixels. */
  barHeight: 8,
  /** Vertical offset of the HP bar below the HP text, pixels. */
  barOffsetY: 30,
  /** Vertical offset of the resonance line below the HP bar, pixels. */
  resonanceOffsetY: 12,
  /** Vertical offset of the ability line below the resonance line, pixels. */
  abilityOffsetY: 20,
  /** Vertical offset of the revive line below the ability line, pixels. */
  reviveOffsetY: 20,
  /** Ability HUD copy. */
  abilityKeyLabel: 'Q',
  abilityReady: 'ГОТОВО',
  shieldLabel: 'ЩИТ',
  reviveLabel: 'ВТОРОЕ ДЫХАНИЕ',
  separator: ' · ',
  /** Boss bar width, pixels. */
  bossBarWidth: 420,
  /** Boss bar height, pixels. */
  bossBarHeight: 10,
  /** Vertical offset of the boss bar below the top edge, pixels. */
  bossBarOffsetY: 66,
  /** Width of the two phase threshold ticks, pixels. */
  bossTickWidth: 2,
} as const;

export type Hud = typeof hud;
