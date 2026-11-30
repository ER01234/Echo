import Phaser from 'phaser';
import { gameConfig } from './data/game-config';
import { SceneKey, sceneOrder } from './data/scenes';
import { AltarScene } from './render/AltarScene';
import { ArchiveScene } from './render/ArchiveScene';
import { BootScene } from './render/BootScene';
import { CreditsScene } from './render/CreditsScene';
import { GameScene } from './render/GameScene';
import { HubScene } from './render/HubScene';
import { MetaScene } from './render/MetaScene';
import { RunEndScene } from './render/RunEndScene';
import { SettingsScene } from './render/SettingsScene';
import { StagingScene } from './render/StagingScene';
import { loadUiFont } from './render/load-font';

/** Every scene key from `sceneOrder` must be mapped to its scene class here. */
const sceneClasses = {
  [SceneKey.Boot]: BootScene,
  [SceneKey.Hub]: HubScene,
  [SceneKey.Meta]: MetaScene,
  [SceneKey.Archive]: ArchiveScene,
  [SceneKey.Altar]: AltarScene,
  [SceneKey.Settings]: SettingsScene,
  [SceneKey.Credits]: CreditsScene,
  [SceneKey.Game]: GameScene,
  [SceneKey.RunEnd]: RunEndScene,
  [SceneKey.Staging]: StagingScene,
} as const;

// Phaser bakes text into canvas textures as soon as a scene is created, so the
// bundled font has to be ready before the game boots. A missing font is not
// fatal: the text styles fall back to monospace.
const fontReady = await loadUiFont(document.fonts);

if (!fontReady) {
  console.warn('[boot] UI font is unavailable; using the monospace fallback');
}

export const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: gameConfig.parent,
  backgroundColor: gameConfig.backgroundColor,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: gameConfig.width,
    height: gameConfig.height,
  },
  pixelArt: true,
  scene: sceneOrder.map((key) => sceneClasses[key]),
});

// Development-only handle for visual smoke checks and the browser console.
// `import.meta.env.DEV` is statically replaced, so production builds drop it.
if (import.meta.env.DEV) {
  (window as Window & { __echoGame?: Phaser.Game }).__echoGame = game;
}
