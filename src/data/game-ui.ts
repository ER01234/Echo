/**
 * Copy shown inside the combat scene.
 *
 * Kept out of the scene so texts can be reviewed and tested without Phaser.
 * The death and victory screens live in `run-end.ts`; this is only the
 * fallback shown when the run cannot offer a portal or an upgrade card.
 */
export const gameUi = {
  victoryTitle: 'КОМНАТА ПРОЙДЕНА',
  victoryHint: 'R — начать заново',
} as const;

export type GameUi = typeof gameUi;
