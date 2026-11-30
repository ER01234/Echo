import type Phaser from 'phaser';
import { palette } from '../data/palette';
import { tutorialConfig } from '../data/tutorial';
import { uiFont } from '../data/typography';

const HINT_DEPTH = 60;

const HINT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${tutorialConfig.fontSize}px`,
  color: palette.text,
  // A thin background-coloured outline keeps the line readable over the arena
  // floor without adding a panel that would cover the fight.
  stroke: palette.bg,
  strokeThickness: 4,
};

/**
 * One-line tutorial hint at the bottom of the combat screen.
 *
 * The scheduler in `src/ui/tutorial.ts` decides which hint is due; this class
 * only draws it and fades the line in and out. It pins itself to the camera,
 * captures no input and owns no game state, so a hint never blocks combat.
 */
export class TutorialHint {
  private readonly label: Phaser.GameObjects.Text;
  private currentText: string | null = null;
  private targetAlpha = 0;

  constructor(scene: Phaser.Scene) {
    this.label = scene.add
      .text(scene.scale.width / 2, tutorialConfig.hintY, '', HINT_STYLE)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(HINT_DEPTH)
      .setAlpha(0)
      .setVisible(false);
  }

  /** Show a line; asking for the line that is already visible is a no-op. */
  show(message: string): void {
    if (this.currentText === message && this.targetAlpha === 1) {
      return;
    }

    if (this.currentText !== message) {
      this.currentText = message;
      this.label.setText(message);
    }

    this.targetAlpha = 1;
    this.label.setVisible(true);
  }

  /** Start fading the line out. */
  hide(): void {
    this.targetAlpha = 0;
  }

  /** Drop the line at once, for portal, choice and end screens. */
  clear(): void {
    this.currentText = null;
    this.targetAlpha = 0;
    this.label.setAlpha(0).setVisible(false);
  }

  /** Advance the fade. `deltaSeconds` is the frame time in seconds. */
  update(deltaSeconds: number): void {
    if (!this.label.visible) {
      return;
    }

    const delta = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? Math.min(deltaSeconds, 1) : 0;
    const current = this.label.alpha;
    const fade =
      this.targetAlpha > current ? tutorialConfig.fadeInSeconds : tutorialConfig.fadeOutSeconds;
    const step = fade > 0 ? delta / fade : 1;
    const alpha =
      this.targetAlpha > current
        ? Math.min(this.targetAlpha, current + step)
        : Math.max(this.targetAlpha, current - step);

    this.label.setAlpha(alpha);

    if (this.targetAlpha === 0 && alpha <= 0) {
      this.label.setVisible(false);
      this.currentText = null;
    }
  }

  destroy(): void {
    this.label.destroy();
  }
}
