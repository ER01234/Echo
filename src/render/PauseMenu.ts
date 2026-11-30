import Phaser from 'phaser';
import { palette } from '../data/palette';
import { pauseConfig } from '../data/pause-ui';
import { uiFont } from '../data/typography';

const OVERLAY_DEPTH = 64;
const PANEL_DEPTH = 65;
const TEXT_DEPTH = 66;

/** What each pause row does when clicked. */
export interface PauseActions {
  readonly resume: () => void;
  readonly restart: () => void;
  readonly hub: () => void;
}

interface PauseRow {
  readonly label: string;
  readonly key: string;
  readonly action: keyof PauseActions;
}

const ROWS: readonly PauseRow[] = [
  { label: pauseConfig.resumeLabel, key: pauseConfig.resumeKey, action: 'resume' },
  { label: pauseConfig.restartLabel, key: pauseConfig.restartKey, action: 'restart' },
  { label: pauseConfig.hubLabel, key: pauseConfig.hubKey, action: 'hub' },
];

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Pause overlay drawn on top of the frozen fight.
 *
 * It owns no game state: `GameScene` stops advancing the simulation while the
 * panel is visible and closes it again on resume. The row labels double as the
 * key hints, and each row is clickable, so the panel works with the keyboard and
 * with the mouse like the other menus in the build.
 */
export class PauseMenu {
  private readonly items: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];
  private readonly summaryText: Phaser.GameObjects.Text;
  private open = false;

  constructor(scene: Phaser.Scene, actions: PauseActions) {
    const { layout, sizes } = pauseConfig;
    const { width, height } = scene.scale;

    const overlay = scene.add
      .rectangle(
        width / 2,
        height / 2,
        width,
        height,
        toColor(palette.void),
        pauseConfig.overlayAlpha,
      )
      .setDepth(OVERLAY_DEPTH)
      .setScrollFactor(0);

    const panel = scene.add
      .rectangle(
        layout.panelX,
        layout.panelY,
        layout.panelWidth,
        layout.panelHeight,
        toColor(palette.panel),
        0.98,
      )
      .setStrokeStyle(2, toColor(palette.line), 0.9)
      .setDepth(PANEL_DEPTH)
      .setScrollFactor(0);

    const title = scene.add
      .text(layout.panelX, layout.titleY, pauseConfig.title, {
        fontFamily: uiFont.stack,
        fontSize: `${sizes.title}px`,
        color: palette.echo,
      })
      .setOrigin(0.5)
      .setDepth(TEXT_DEPTH)
      .setScrollFactor(0);

    const subtitle = scene.add
      .text(layout.panelX, layout.subtitleY, pauseConfig.subtitle, {
        fontFamily: uiFont.stack,
        fontSize: `${sizes.subtitle}px`,
        color: palette.muted,
      })
      .setOrigin(0.5)
      .setDepth(TEXT_DEPTH)
      .setScrollFactor(0);

    this.summaryText = scene.add
      .text(layout.panelX, layout.summaryY, '', {
        fontFamily: uiFont.stack,
        fontSize: `${sizes.summary}px`,
        color: palette.text,
      })
      .setOrigin(0.5)
      .setDepth(TEXT_DEPTH)
      .setScrollFactor(0);

    this.items.push(overlay, panel, title, subtitle, this.summaryText);

    ROWS.forEach((row, index) => {
      const y = layout.rowYs[index] ?? layout.rowYs[0];
      const frame = scene.add
        .rectangle(layout.panelX, y, layout.rowWidth, layout.rowHeight, toColor(palette.echo), 0.08)
        .setStrokeStyle(2, toColor(palette.echo), 0.85)
        .setDepth(PANEL_DEPTH + 1)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true });

      frame.on('pointerover', () => frame.setFillStyle(toColor(palette.echo), 0.2));
      frame.on('pointerout', () => frame.setFillStyle(toColor(palette.echo), 0.08));
      frame.on('pointerdown', () => {
        actions[row.action]();
      });

      const label = scene.add
        .text(layout.panelX, y, `${row.label} [${row.key}]`, {
          fontFamily: uiFont.stack,
          fontSize: `${sizes.row}px`,
          color: palette.text,
        })
        .setOrigin(0.5)
        .setDepth(TEXT_DEPTH)
        .setScrollFactor(0);

      this.items.push(frame, label);
    });

    const hint = scene.add
      .text(layout.panelX, layout.hintY, pauseConfig.hint, {
        fontFamily: uiFont.stack,
        fontSize: `${sizes.hint}px`,
        color: palette.muted,
      })
      .setOrigin(0.5)
      .setDepth(TEXT_DEPTH)
      .setScrollFactor(0);

    this.items.push(hint);
    this.setVisible(false);
  }

  /** True while the panel is on screen. */
  get isOpen(): boolean {
    return this.open;
  }

  /** Show the panel with a fresh run summary. */
  show(summary: string): void {
    this.summaryText.setText(summary);
    this.open = true;
    this.setVisible(true);
  }

  /** Hide the panel; the scene decides when to resume. */
  hide(): void {
    this.open = false;
    this.setVisible(false);
  }

  destroy(): void {
    for (const item of this.items) {
      item.destroy();
    }

    this.items.length = 0;
  }

  private setVisible(visible: boolean): void {
    for (const item of this.items) {
      item.setVisible(visible);
    }
  }
}
