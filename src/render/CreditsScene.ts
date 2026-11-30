import Phaser from 'phaser';
import { creditsConfig } from '../data/credits';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import { uiFont } from '../data/typography';

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Credits screen (task 5.4).
 *
 * Reached from the hub with `I`; lists the engine, the font, the vendored sound
 * generator and the procedural art and music with their licences. Everything is
 * data from `src/data/credits.ts` and mirrors `docs/CREDITS.md`, so the legal
 * page cannot drift away from what the build actually ships.
 */
export class CreditsScene extends Phaser.Scene {
  private exitKeys: Phaser.Input.Keyboard.Key[] = [];
  private leaving = false;

  constructor() {
    super({ key: SceneKey.Credits });
  }

  create(): void {
    const { layout, sizes } = creditsConfig;

    this.leaving = false;
    this.cameras.main.setBackgroundColor(palette.bg);

    this.text(layout.titleX, layout.titleY, creditsConfig.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      creditsConfig.subtitle,
      sizes.subtitle,
      palette.muted,
    );

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(layout.dividerLeft, layout.dividerY, layout.dividerRight, layout.dividerY);

    this.add
      .rectangle(
        layout.panelLeft,
        layout.panelTop,
        layout.panelWidth,
        layout.panelHeight,
        toColor(palette.panel),
        0.5,
      )
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.6);

    creditsConfig.entries.forEach((entry, index) => {
      const y = layout.firstEntryY + index * layout.entryStep;

      this.text(layout.labelX, y, entry.label, sizes.label, palette.muted).setOrigin(0, 0.5);
      this.text(layout.valueX, y, entry.value, sizes.value, palette[entry.color]).setOrigin(0, 0.5);
    });

    this.text(
      (layout.panelLeft + layout.panelWidth / 2) | 0,
      layout.footerY,
      creditsConfig.footer,
      sizes.footer,
      palette.heal,
    ).setOrigin(0.5);

    this.text(
      (layout.panelLeft + layout.panelWidth / 2) | 0,
      layout.noteY,
      creditsConfig.note,
      sizes.note,
      palette.muted,
    ).setOrigin(0.5);

    this.text(
      (layout.panelLeft + layout.panelWidth / 2) | 0,
      layout.hintY,
      creditsConfig.hint,
      sizes.hint,
      palette.muted,
    ).setOrigin(0.5);

    this.bindKeys();
  }

  override update(): void {
    if (this.leaving) {
      return;
    }

    if (this.exitKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.exit();
    }
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, { fontFamily: uiFont.stack, fontSize: `${size}px`, color });
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('CreditsScene needs the keyboard input plugin');
    }

    this.exitKeys = [
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  private exit(): void {
    this.leaving = true;
    this.scene.start(SceneKey.Hub, {});
  }
}
