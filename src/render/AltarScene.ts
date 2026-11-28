import Phaser from 'phaser';
import { altarConfig } from '../data/altar';
import { echoConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import { palette } from '../data/palette';
import { depthNumerals } from '../data/run-end';
import { SceneKey } from '../data/scenes';
import type { SaveData } from '../data/save';
import { tagLabels, tagPaletteKeys } from '../data/tags';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import { echoValue, meltEcho } from '../meta/altar';
import { loadSave, writeSave } from '../meta/save';
import type { SaveStorage } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';
import { echoPower } from '../sim/echo';
import { dominantTag } from '../sim/tags';

interface AltarCard {
  readonly index: number;
  readonly echo: EchoSnapshot | null;
  readonly frame: Phaser.GameObjects.Rectangle;
  readonly action: Phaser.GameObjects.Text;
  readonly accent: number;
}

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Altar screen (task 3.8).
 *
 * docs/02 section 6: spare Echoes can be fed to the Altar for shards. The scene
 * is a thin shell over `meta/altar.ts`: it renders the three stored memories and
 * their price, asks for a second press before destroying anything, and writes
 * the result immediately. A failed write leaves the store untouched, which is
 * the safest behaviour for a destructive action.
 */
export class AltarScene extends Phaser.Scene {
  private storage!: SaveStorage;
  private save!: SaveData;
  private shardsText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private messageTween: Phaser.Tweens.Tween | null = null;
  private cardsLayer!: Phaser.GameObjects.Container;
  private cards: AltarCard[] = [];
  private slotKeys: Phaser.Input.Keyboard.Key[] = [];
  private backKeys: Phaser.Input.Keyboard.Key[] = [];
  private selectedIndex: number | null = null;
  private confirmIndex: number | null = null;
  private confirmUntil = 0;

  constructor() {
    super({ key: SceneKey.Altar });
  }

  create(): void {
    this.storage = createLocalStorageSaveStorage();
    this.save = loadSave(this.storage).save;
    this.cards = [];
    this.selectedIndex = null;
    this.confirmIndex = null;

    this.cameras.main.setBackgroundColor(palette.bg);
    this.cardsLayer = this.add.container(0, 0);
    this.createHeader();
    this.createCards();
    this.createFooter();
    this.bindKeys();
    this.renderState();
  }

  override update(): void {
    if (this.confirmIndex !== null && this.time.now >= this.confirmUntil) {
      this.confirmIndex = null;
      this.renderState();
    }

    this.slotKeys.forEach((key, index) => {
      if (Phaser.Input.Keyboard.JustDown(key)) {
        this.activateSlot(index);
      }
    });

    if (this.backKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.scene.start(SceneKey.Hub, {});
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

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.cardsLayer.add(object);

    return object;
  }

  private createHeader(): void {
    const { layout, sizes } = altarConfig;

    this.text(layout.titleX, layout.titleY, altarConfig.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      altarConfig.subtitle,
      sizes.subtitle,
      palette.muted,
    );

    this.shardsText = this.text(
      layout.shardsX,
      layout.shardsY,
      '',
      sizes.shards,
      palette.shard,
    ).setOrigin(1, 0);

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(layout.dividerLeft, layout.dividerY, layout.dividerRight, layout.dividerY);

    this.text(
      layout.titleX,
      layout.slotsLabelY,
      altarConfig.slotsLabel,
      sizes.section,
      palette.muted,
    )
      .setLetterSpacing(4)
      .setOrigin(0, 1);
  }

  private createFooter(): void {
    const { layout, sizes } = altarConfig;
    const centerX = this.scale.width / 2;

    this.text(
      centerX,
      layout.formulaY,
      altarConfig.formula,
      sizes.formula,
      palette.muted,
    ).setOrigin(0.5);
    this.text(
      centerX,
      layout.warningY,
      altarConfig.warning,
      sizes.warning,
      palette.danger,
    ).setOrigin(0.5);
    this.text(centerX, layout.hintY, altarConfig.hint, sizes.hint, palette.muted).setOrigin(0.5);

    this.messageText = this.text(
      centerX,
      layout.messageY,
      '',
      sizes.message,
      palette.shard,
    ).setOrigin(0.5);
  }

  private createCards(): void {
    const { layout, sizes } = altarConfig;

    for (let index = 0; index < echoConfig.maxSlots; index += 1) {
      const echo = this.save.echoes[index] ?? null;
      const centerX =
        layout.cardLeft + layout.cardWidth / 2 + index * (layout.cardWidth + layout.cardGap);
      const top = layout.cardTop;
      const accent = echo ? this.echoAccent(echo) : toColor(palette.echo);
      const frame = this.track(
        this.add
          .rectangle(
            centerX,
            top,
            layout.cardWidth,
            layout.cardHeight,
            toColor(palette.panel),
            0.98,
          )
          .setOrigin(0.5, 0)
          .setStrokeStyle(1, toColor(palette.line), 0.9),
      );

      this.track(
        this.text(
          centerX - layout.cardWidth / 2 + layout.padding,
          top + layout.cardKeyOffset,
          `[${index + 1}]`,
          sizes.cardLine,
          echo ? palette.echo : palette.muted,
        ),
      );

      const action = this.track(
        this.text(
          centerX,
          top + layout.cardActionOffset,
          '',
          sizes.cardAction,
          palette.muted,
        ).setOrigin(0.5, 1),
      );

      if (echo !== null) {
        this.createEchoContent(centerX, top, echo);

        frame.setInteractive({ useHandCursor: true });
        frame.on('pointerover', () => frame.setStrokeStyle(2, accent));
        frame.on('pointerout', () => this.renderState());
        frame.on('pointerdown', () => this.activateSlot(index));
      } else {
        this.createEmptyContent(centerX, top);
      }

      this.cards.push({ index, echo, frame, action, accent });
    }
  }

  private createEchoContent(centerX: number, top: number, echo: EchoSnapshot): void {
    const { layout, sizes } = altarConfig;
    const tag = dominantTag(echo.tags);
    const power = echoPower(echo.depthReached).toFixed(1);
    const numeral =
      depthNumerals[Math.min(depthNumerals.length - 1, Math.max(0, echo.depthReached))];

    this.track(
      this.text(centerX, top + layout.cardTitleOffset, echo.name, sizes.cardTitle, palette.echo)
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(layout.cardWidth - layout.padding * 2, true),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardLineOffset,
        `${altarConfig.depthLabel} ${numeral}${altarConfig.separator}${altarConfig.powerLabel} ${power}`,
        sizes.cardLine,
        palette.muted,
      ).setOrigin(0.5, 0),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardWeaponsOffset,
        this.weaponLabel(echo),
        sizes.cardLine,
        palette.text,
      )
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(layout.cardWidth - layout.padding * 2, true)
        .setLineSpacing(4),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardUpgradesOffset,
        `${altarConfig.upgradesLabel} ${echo.upgrades.length}`,
        sizes.cardLine,
        palette.muted,
      ).setOrigin(0.5, 0),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardTagOffset,
        tag ? `${altarConfig.tagLabel} ${tagLabels[tag]}` : altarConfig.noTag,
        sizes.cardTag,
        tag ? palette[tagPaletteKeys[tag]] : palette.muted,
      ).setOrigin(0.5, 0),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardValueOffset,
        `${altarConfig.valueLabel} ${echoValue(echo)}`,
        sizes.cardValue,
        palette.shard,
      ).setOrigin(0.5, 0),
    );
  }

  private createEmptyContent(centerX: number, top: number): void {
    const { layout, sizes } = altarConfig;

    this.track(
      this.text(
        centerX,
        top + layout.cardTitleOffset,
        altarConfig.emptyTitle,
        sizes.cardTitle,
        palette.muted,
      ).setOrigin(0.5, 0),
    );

    this.track(
      this.text(
        centerX,
        top + layout.cardWeaponsOffset,
        altarConfig.emptyBody,
        sizes.cardLine,
        palette.muted,
      )
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(layout.cardWidth - layout.padding * 2, true)
        .setLineSpacing(4),
    );
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('AltarScene needs the keyboard input plugin');
    }

    const numberKeys = [
      Phaser.Input.Keyboard.KeyCodes.ONE,
      Phaser.Input.Keyboard.KeyCodes.TWO,
      Phaser.Input.Keyboard.KeyCodes.THREE,
    ];

    this.slotKeys = numberKeys.slice(0, echoConfig.maxSlots).map((code) => keyboard.addKey(code));
    this.backKeys = [
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  private renderState(): void {
    this.shardsText.setText(`${altarConfig.shardsLabel} ${this.save.meta.shards}`);

    for (const card of this.cards) {
      if (card.echo === null) {
        card.frame.setStrokeStyle(1, toColor(palette.line), 0.55);
        card.action.setText('');
        continue;
      }

      const armed = this.confirmIndex === card.index;
      const selected = this.selectedIndex === card.index;

      if (armed) {
        card.frame.setStrokeStyle(3, toColor(palette.danger), 1);
        card.action.setText(altarConfig.confirmLabel).setColor(palette.danger);
        continue;
      }

      if (selected) {
        card.frame.setStrokeStyle(2, toColor(palette.echo), 1);
        card.action.setText(altarConfig.meltLabel).setColor(palette.echo);
        continue;
      }

      card.frame.setStrokeStyle(1, card.accent, 0.8);
      card.action.setText(altarConfig.meltLabel).setColor(palette.muted);
    }
  }

  private activateSlot(index: number): void {
    const card = this.cards[index];

    if (card === undefined || card.echo === null) {
      this.flash(altarConfig.emptySlotMessage, palette.muted);
      return;
    }

    if (this.confirmIndex === index) {
      this.melt(card.echo.createdAt);
      return;
    }

    this.selectedIndex = index;
    this.confirmIndex = index;
    this.confirmUntil = this.time.now + altarConfig.confirmTimeoutMs;
    this.renderState();
    this.flash(altarConfig.confirmHint, palette.danger);
  }

  private melt(createdAt: number): void {
    const result = meltEcho(this.save, createdAt);

    if (result.state !== 'melted' || result.melted === null) {
      this.confirmIndex = null;
      this.selectedIndex = null;
      this.renderState();
      this.flash(altarConfig.missingMessage, palette.danger);
      return;
    }

    if (!writeSave(this.storage, result.save)) {
      this.confirmIndex = null;
      this.selectedIndex = null;
      this.renderState();
      this.flash(altarConfig.storageFailedMessage, palette.danger);
      return;
    }

    this.save = result.save;
    this.confirmIndex = null;
    this.selectedIndex = null;
    this.rebuildCards();
    this.renderState();
    this.flash(
      `${result.melted.name}${altarConfig.separator}${altarConfig.meltedMessage}${altarConfig.separator}+${result.value}`,
      palette.shard,
    );
  }

  private rebuildCards(): void {
    this.cards = [];
    this.cardsLayer.removeAll(true);
    this.createCards();
  }

  private echoAccent(echo: EchoSnapshot): number {
    const tag = dominantTag(echo.tags);

    return toColor(tag ? palette[tagPaletteKeys[tag]] : palette.echo);
  }

  private weaponLabel(echo: EchoSnapshot): string {
    if (echo.weapons.length === 0) {
      return altarConfig.noWeapons;
    }

    return echo.weapons.map((id) => weaponDefinitions[id].name).join(altarConfig.separator);
  }

  private flash(text: string, color: string): void {
    this.messageTween?.stop();
    this.messageText.setText(text).setColor(color).setAlpha(1).setVisible(true);
    this.messageTween = this.tweens.add({
      targets: this.messageText,
      alpha: 0,
      delay: 1200,
      duration: 500,
      onComplete: () => this.messageText.setVisible(false),
    });
  }
}
