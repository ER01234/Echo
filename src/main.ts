import Phaser from 'phaser';
import { gameConfig } from './data/game-config';
import { SceneKey, sceneOrder } from './data/scenes';
import { BootScene } from './render/BootScene';
import { GameScene } from './render/GameScene';

/** Every scene key from `sceneOrder` must be mapped to its scene class here. */
const sceneClasses = {
  [SceneKey.Boot]: BootScene,
  [SceneKey.Game]: GameScene,
} as const;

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
