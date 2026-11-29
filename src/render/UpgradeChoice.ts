import Phaser from 'phaser';
import { palette } from '../data/palette';
import { rarityPaletteKeys } from '../data/rarity';
import { uiFont } from '../data/typography';
import { upgradeUi } from '../data/upgrade-ui';
import type { ChoiceCard } from '../sim/choice';

const OVERLAY_DEPTH = 90;
const CARD_DEPTH = 91;
const CARD_TEXT_DEPTH = 92;

const SELECT_KEYS: Readonly<Record<string, number>> = {
  Digit1: 0,
  Numpad1: 0,
  Digit2: 1,
  Numpad2: 1,
  Digit3: 2,
  Numpad3: 2,
  Digit4: 3,
  Numpad4: 3,
};

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

export type UpgradePickHandler = (card: ChoiceCard) => void;

/** Optional copy overrides: the mutation screen reuses this overlay. */
export interface UpgradeChoiceOptions {
  readonly title?: string;
  readonly hint?: string;
}

/**
 * Post-room "choose one of three" overlay (task 2.2).
 *
 * The overlay is presentation only: it receives the already rolled upgrades and
 * calls back with the chosen one. Input is handled by a single scene-level
 * keydown listener plus clickable cards, and every created object is tracked so
 * `destroy()` can remove the whole screen before the scene restarts.
 */
export class UpgradeChoice {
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
    private readonly cards: readonly ChoiceCard[],
    private readonly onPick: UpgradePickHandler,
    options: UpgradeChoiceOptions = {},
  ) {
    const title = options.title ?? upgradeUi.title;
    const hint = options.hint ?? (cards.length > 3 ? upgradeUi.hintFour : upgradeUi.hint);
    const { width, height } = scene.scale;
    const card = upgradeUi.card;
    // Four cards must fit the same 1280 px row; three keep the authored width.
    const availableWidth = width - 80;
    const cardWidth = Math.min(
      card.width,
      Math.floor((availableWidth - card.gap * Math.max(0, cards.length - 1)) / cards.length),
    );
    const totalWidth = cards.length * cardWidth + Math.max(0, cards.length - 1) * card.gap;
    const startX = width / 2 - totalWidth / 2 + cardWidth / 2;
    const centerY = height / 2 + 30;

    this.keyboard = scene.input.keyboard;
    this.keyboard?.on('keydown', this.handleKeyDown);

    const overlay = scene.add
      .rectangle(0, 0, width, height, toColor(palette.void), 0.84)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(OVERLAY_DEPTH);

    this.objects.push(overlay);

    this.createText(
      width / 2,
      92,
      title,
      { fontSize: upgradeUi.sizes.title, color: palette.text },
      OVERLAY_DEPTH + 1,
    ).setOrigin(0.5, 0.5);

    cards.forEach((choice, index) => {
      this.createCard(choice, index, startX + index * (cardWidth + card.gap), centerY, cardWidth);
    });

    this.createText(
      width / 2,
      height - 48,
      hint,
      { fontSize: upgradeUi.sizes.hint, color: palette.muted },
      OVERLAY_DEPTH + 1,
    ).setOrigin(0.5, 0.5);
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
    if (this.picked || index < 0 || index >= this.cards.length) {
      return;
    }

    this.picked = true;
    const card = this.cards[index];

    this.destroy();
    this.onPick(card);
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

  private createCard(card: ChoiceCard, index: number, x: number, y: number, width: number): void {
    const layout = upgradeUi.card;
    const rarityColor =
      card.kind === 'weapon' ? palette.echo : palette[rarityPaletteKeys[card.rarity]];
    const label =
      card.kind === 'weapon'
        ? upgradeUi.weaponLabel
        : card.upgrade.kind === 'mutation'
          ? upgradeUi.mutationLabel
          : upgradeUi.rarityLabels[card.rarity];
    const wrapWidth = width - layout.padding * 2;
    const top = y - layout.height / 2;
    const background = this.scene.add
      .rectangle(x, y, width, layout.height, toColor(palette.panel), 0.98)
      .setStrokeStyle(2, toColor(rarityColor))
      .setScrollFactor(0)
      .setDepth(CARD_DEPTH)
      .setInteractive({ useHandCursor: true });

    background.on('pointerover', () => background.setStrokeStyle(3, toColor(rarityColor)));
    background.on('pointerout', () => background.setStrokeStyle(2, toColor(rarityColor)));
    background.on('pointerdown', () => this.select(index));
    this.objects.push(background);

    this.createText(
      x,
      top + layout.padding,
      label,
      { fontSize: upgradeUi.sizes.rarity, color: rarityColor },
      CARD_TEXT_DEPTH,
    ).setOrigin(0.5, 0);

    this.createText(
      x,
      top + layout.padding + 28,
      card.name,
      { fontSize: upgradeUi.sizes.name, color: palette.text },
      CARD_TEXT_DEPTH,
    )
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(wrapWidth, true);

    this.createText(
      x,
      top + layout.padding + 112,
      card.description,
      { fontSize: upgradeUi.sizes.body, color: palette.muted },
      CARD_TEXT_DEPTH,
    )
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(wrapWidth, true)
      .setLineSpacing(6);

    this.createText(
      x,
      top + layout.height - layout.padding,
      `[${index + 1}]`,
      { fontSize: upgradeUi.sizes.name, color: palette.echo },
      CARD_TEXT_DEPTH,
    ).setOrigin(0.5, 1);
  }
}
