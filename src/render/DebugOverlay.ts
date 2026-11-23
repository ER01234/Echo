import Phaser from 'phaser';
import { debugOverlay } from '../data/debug';
import { palette } from '../data/palette';
import { uiFont } from '../data/typography';
import type { World } from '../sim/world';

const DEBUG_DEPTH = 60;

const colors = {
  panel: Phaser.Display.Color.HexStringToColor(palette.panel).color,
  muted: palette.muted,
};

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.debug}px`,
  color: colors.muted,
  lineSpacing: 4,
};

/**
 * Corner overlay for `?debug=1`: FPS, live entity counts and the run seed.
 *
 * It only reads the world, and refreshes on an interval instead of every frame
 * because Phaser re-renders a text texture on every `setText`.
 */
export class DebugOverlay {
  private readonly text: Phaser.GameObjects.Text;
  private lastRefresh = Number.NEGATIVE_INFINITY;

  constructor(scene: Phaser.Scene) {
    const y = scene.scale.height - debugOverlay.margin;

    scene.add
      .rectangle(debugOverlay.margin - 12, y + 12, 200, 132, colors.panel, 0.7)
      .setOrigin(0, 1)
      .setScrollFactor(0)
      .setDepth(DEBUG_DEPTH - 1);

    this.text = scene.add
      .text(debugOverlay.margin, y, '', TEXT_STYLE)
      .setOrigin(0, 1)
      .setScrollFactor(0)
      .setDepth(DEBUG_DEPTH);
  }

  update(world: World, fps: number, nowMs: number): void {
    if (nowMs - this.lastRefresh < debugOverlay.refreshMs) {
      return;
    }

    this.lastRefresh = nowMs;

    const content = [
      `${debugOverlay.fpsLabel} ${fps.toFixed(0)}`,
      `${debugOverlay.entitiesLabel} ${world.activeCount}`,
      `${debugOverlay.enemiesLabel} ${world.enemies.length}`,
      `${debugOverlay.projectilesLabel} ${world.projectiles.length}`,
      `${debugOverlay.shardsLabel} ${world.shards.length}`,
      `${debugOverlay.seedLabel} ${world.seed}`,
    ].join('\n');

    if (this.text.text !== content) {
      this.text.setText(content);
    }
  }
}
