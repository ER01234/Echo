import Phaser from 'phaser';
import { palette } from '../data/palette';
import { portalUi } from '../data/portal-ui';
import { uiFont } from '../data/typography';
import type { PortalDefinition } from '../data/portals';

const OVERLAY_DEPTH = 90;
const CARD_DEPTH = 91;
const CARD_TEXT_DEPTH = 92;

const SELECT_KEYS: Readonly<Record<string, number>> = {
  Digit1: 0,
  Numpad1: 0,
  Digit2: 1,
  Numpad2: 1,
};

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

export type PortalPickHandler = (portal: PortalDefinition) => void;

/**
 * Post-room two-portal overlay (task 2.10).
 *
 * Presentation only: the pair is already rolled by `sim/portal.ts`. The overlay
 * handles 1/2 and clicks, then reports the chosen portal and destroys itself.
 */
export class PortalChoice {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin | null;
  private destroyed = false;
  private picked = false;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const index = SELECT_KEYS[event.code];

    if (index !== undefined) {
      this.select(index);
    }
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly portals: readonly [PortalDefinition, PortalDefinition],
    private readonly onPick: PortalPickHandler,
  ) {
    const { width, height } = scene.scale;
    const card = portalUi.card;
    const totalWidth = portals.length * card.width + (portals.length - 1) * card.gap;
    const startX = width / 2 - totalWidth / 2 + card.width / 2;
    const centerY = height / 2 + 18;

    this.keyboard = scene.input.keyboard;
    this.keyboard?.on('keydown', this.handleKeyDown);

    this.objects.push(
      scene.add
        .rectangle(0, 0, width, height, toColor(palette.void), 0.86)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(OVERLAY_DEPTH),
    );

    this.createText(
      width / 2,
      78,
      portalUi.title,
      { fontSize: portalUi.sizes.title, color: palette.text },
      OVERLAY_DEPTH + 1,
    ).setOrigin(0.5);

    this.createText(
      width / 2,
      126,
      portalUi.subtitle,
      { fontSize: portalUi.sizes.subtitle, color: palette.muted },
      OVERLAY_DEPTH + 1,
    ).setOrigin(0.5);

    portals.forEach((portal, index) => {
      this.createCard(portal, index, startX + index * (card.width + card.gap), centerY);
    });

    this.createText(
      width / 2,
      height - 46,
      portalUi.hint,
      { fontSize: portalUi.sizes.hint, color: palette.muted },
      OVERLAY_DEPTH + 1,
    ).setOrigin(0.5);
  }

  /** Remove the overlay and its keyboard listener. Safe to call twice. */
  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.keyboard?.off('keydown', this.handleKeyDown);

    for (const object of this.objects) {
      object.destroy();
    }

    this.objects.length = 0;
  }

  private select(index: number): void {
    if (this.picked || index < 0 || index >= this.portals.length) {
      return;
    }

    this.picked = true;
    const portal = this.portals[index];

    this.destroy();
    this.onPick(portal);
  }

  private createText(
    x: number,
    y: number,
    text: string,
    style: { readonly fontSize: number; readonly color: string },
    depth: number,
  ): Phaser.GameObjects.Text {
    const object = this.scene.add
      .text(x, y, text, {
        fontFamily: uiFont.stack,
        fontSize: `${style.fontSize}px`,
        color: style.color,
      })
      .setScrollFactor(0)
      .setDepth(depth);

    this.objects.push(object);

    return object;
  }

  private createCard(portal: PortalDefinition, index: number, x: number, y: number): void {
    const layout = portalUi.card;
    const color = palette[portal.color];
    const top = y - layout.height / 2;
    const cardColor = toColor(color);
    const background = this.scene.add
      .rectangle(x, y, layout.width, layout.height, toColor(palette.panel), 0.98)
      .setStrokeStyle(3, cardColor)
      .setScrollFactor(0)
      .setDepth(CARD_DEPTH)
      .setInteractive({ useHandCursor: true });

    background.on('pointerover', () => background.setStrokeStyle(5, cardColor));
    background.on('pointerout', () => background.setStrokeStyle(3, cardColor));
    background.on('pointerdown', () => this.select(index));
    this.objects.push(background);

    this.objects.push(
      this.scene.add
        .circle(x, top + 78, 42, cardColor, 0.14)
        .setStrokeStyle(3, cardColor, 0.95)
        .setScrollFactor(0)
        .setDepth(CARD_TEXT_DEPTH - 1),
    );

    this.objects.push(
      this.scene.add
        .circle(x, top + 78, 24, cardColor, 0.2)
        .setStrokeStyle(1, cardColor, 0.7)
        .setScrollFactor(0)
        .setDepth(CARD_TEXT_DEPTH - 1),
    );

    this.createText(
      x,
      top + 132,
      portal.name,
      { fontSize: portalUi.sizes.name, color },
      CARD_TEXT_DEPTH,
    ).setOrigin(0.5, 0);

    this.createText(
      x,
      top + 190,
      portal.description,
      { fontSize: portalUi.sizes.body, color: palette.muted },
      CARD_TEXT_DEPTH,
    )
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(layout.width - layout.padding * 2, true)
      .setLineSpacing(6);

    this.createText(
      x,
      top + layout.height - layout.padding,
      `[${index + 1}]`,
      { fontSize: portalUi.sizes.key, color: palette.echo },
      CARD_TEXT_DEPTH,
    ).setOrigin(0.5, 1);
  }
}
