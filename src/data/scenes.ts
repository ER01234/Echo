/**
 * Scene keys and their boot order.
 *
 * Deliberately free of Phaser imports so plain Node tests can validate the
 * registration order without booting the engine.
 */
export const SceneKey = {
  Boot: 'BootScene',
  Hub: 'HubScene',
  Meta: 'MetaScene',
  Archive: 'ArchiveScene',
  Altar: 'AltarScene',
  Settings: 'SettingsScene',
  Credits: 'CreditsScene',
  Game: 'GameScene',
  RunEnd: 'RunEndScene',
  Staging: 'StagingScene',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/**
 * Scenes are registered in this order: the first entry is the start scene.
 * Every key here must have a class registered in `src/main.ts`.
 */
export const sceneOrder: readonly SceneKey[] = [
  SceneKey.Boot,
  SceneKey.Hub,
  SceneKey.Meta,
  SceneKey.Archive,
  SceneKey.Altar,
  SceneKey.Settings,
  SceneKey.Credits,
  SceneKey.Game,
  SceneKey.RunEnd,
  SceneKey.Staging,
];
