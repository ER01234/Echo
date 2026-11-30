/**
 * Pause overlay copy and layout (task 5.4).
 *
 * docs/02-game-design.md, section 12 asks for a pause screen with continue,
 * restart and "back to the hub". The overlay lives inside `GameScene` instead
 * of being a separate scene: the run keeps its world, camera and HUD, and the
 * simulation simply stops advancing while the panel is open.
 *
 * Sizes are game pixels at the 1280x720 design resolution; colours come from
 * `palette.ts` in the scene.
 */
export const pauseConfig = {
  title: 'ПАУЗА',
  subtitle: 'БОЙ ОСТАНОВЛЕН',
  /** Line under the subtitle: where the player is and how the run is going. */
  summaryTemplate: 'КОМНАТА {room} ИЗ {total} · HP {hp}/{maxHp} · ОСКОЛКИ {shards}',
  resumeLabel: 'ПРОДОЛЖИТЬ',
  resumeKey: 'ESC / P',
  restartLabel: 'НОВЫЙ ЗАБЕГ',
  restartKey: 'R',
  hubLabel: 'В ХАБ',
  hubKey: 'H',
  hint: 'ESC / P — ПРОДОЛЖИТЬ · R — НОВЫЙ ЗАБЕГ · H — В ХАБ',
  /** Music plays quieter while the panel is open, then returns to the setting. */
  musicDuck: 0.35,
  /** Dimming behind the panel; the frozen fight stays visible. */
  overlayAlpha: 0.72,
  sizes: {
    title: 26,
    subtitle: 11,
    summary: 12,
    row: 15,
    hint: 11,
  },
  /** Scene layout in game pixels at the 1280x720 design resolution. */
  layout: {
    panelWidth: 560,
    panelHeight: 340,
    /** Panel centre. */
    panelX: 640,
    panelY: 360,
    titleY: 236,
    subtitleY: 272,
    summaryY: 302,
    rowWidth: 440,
    rowHeight: 46,
    /** Row centres: continue, new run, back to the hub. */
    rowYs: [340, 398, 456],
    hintY: 500,
  },
} as const;

export type PauseConfig = typeof pauseConfig;
