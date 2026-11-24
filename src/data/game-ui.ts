/**
 * Copy shown inside the combat scene.
 *
 * Kept out of the scene so texts can be reviewed and tested without Phaser.
 */
export const gameUi = {
  deathTitle: 'ЭХО ПОГИБЛО',
  deathHint: 'R — начать заново',
  victoryTitle: 'КОМНАТА ПРОЙДЕНА',
  victoryHint: 'R — начать заново',
  bossVictoryTitle: 'КАМЕННЫЙ СТРАЖ ПОВЕРЖЕН',
  bossVictoryHint: 'Биом 1 пройден. R — новый забег',
} as const;

export type GameUi = typeof gameUi;
