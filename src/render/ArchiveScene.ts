import Phaser from 'phaser';
import { achievementList } from '../data/achievements';
import { archiveConfig } from '../data/archive';
import { memoryRankConfig } from '../data/memory';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import type { SaveData } from '../data/save';
import { uiFont } from '../data/typography';
import { unlockedAchievements } from '../meta/achievements';
import { buyMemoryRank, memoryEchoPower, memoryRank } from '../meta/memory';
import { loadSave, writeSave } from '../meta/save';
import type { SaveStorage } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Archive of achievements and the repeatable Memory rank (task 4.6).
 *
 * The scene only renders the save and asks the pure layer to buy a rank. Ten
 * cards show their condition, whether it is earned and the Memory it paid; the
 * footer spends Memory on Echo power so the second currency keeps a sink after
 * the Pyromancer is unlocked in the hub.
 */
export class ArchiveScene extends Phaser.Scene {
  private storage!: SaveStorage;
  private save!: SaveData;
  private statusText!: Phaser.GameObjects.Text;
  private rankKey!: Phaser.Input.Keyboard.Key;
  private exitKeys: Phaser.Input.Keyboard.Key[] = [];

  constructor() {
    super({ key: SceneKey.Archive });
  }

  create(data: { bought?: boolean } = {}): void {
    this.storage = createLocalStorageSaveStorage();

    const { save } = loadSave(this.storage);

    this.save = save;
    this.cameras.main.setBackgroundColor(palette.bg);

    this.createHeader();
    this.createCards();
    this.createRankRow();
    this.createFooter();
    this.bindKeys();

    if (data.bought === true) {
      this.setStatus(
        replaceTokens(archiveConfig.memoryBoughtTemplate, {
          power: powerLabel(memoryEchoPower(memoryRank(this.save))),
        }),
        palette.heal,
      );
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

  private createHeader(): void {
    const { layout, sizes } = archiveConfig;
    const unlocked = unlockedAchievements(this.save);

    this.text(layout.titleX, layout.titleY, archiveConfig.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      archiveConfig.subtitle,
      sizes.subtitle,
      palette.muted,
    );
    this.text(
      layout.currencyX,
      layout.currencyY,
      `${archiveConfig.memoryLabel} ${this.save.meta.memory}`,
      sizes.currency,
      palette.resonance,
    ).setOrigin(1, 0);
    this.text(
      layout.counterX,
      layout.counterY,
      replaceTokens(archiveConfig.counterTemplate, {
        done: String(unlocked.length),
        total: String(achievementList.length),
      }),
      sizes.counter,
      palette.muted,
    );

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(
      layout.titleX,
      layout.counterY + 18,
      layout.currencyX,
      layout.counterY + 18,
    );
  }

  private createCards(): void {
    const { layout, sizes } = archiveConfig;
    const owned = new Set(unlockedAchievements(this.save).map((entry) => entry.id));
    const columns = [layout.cardLeft, layout.cardRight];
    const rowStep = layout.cardHeight + layout.cardRowGap;

    achievementList.forEach((definition, index) => {
      const x = columns[index % 2] ?? layout.cardLeft;
      const y = layout.cardTop + Math.floor(index / 2) * rowStep;
      const unlocked = owned.has(definition.id);
      const accent = toColor(unlocked ? palette.echo : palette.line);

      this.add
        .rectangle(x, y, layout.cardWidth, layout.cardHeight, toColor(palette.panel), 0.98)
        .setOrigin(0, 0)
        .setStrokeStyle(unlocked ? 2 : 1, accent, unlocked ? 1 : 0.8);

      this.text(
        x + layout.numberOffset,
        y + layout.nameY,
        String(index + 1).padStart(2, '0'),
        sizes.cardBadge,
        unlocked ? palette.echo : palette.muted,
      );

      this.text(
        x + layout.nameX,
        y + layout.nameY,
        definition.name,
        sizes.cardName,
        unlocked ? palette.echo : palette.muted,
      );

      this.text(
        x + layout.nameX,
        y + layout.bodyY,
        definition.description,
        sizes.cardBody,
        unlocked ? palette.text : palette.muted,
      )
        .setWordWrapWidth(layout.cardWidth - layout.nameX - layout.padding, true)
        .setLineSpacing(4);

      this.text(
        x + layout.cardWidth - layout.padding,
        y + layout.badgeY,
        unlocked ? archiveConfig.unlockedLabel : archiveConfig.lockedLabel,
        sizes.cardBadge,
        unlocked ? palette.heal : palette.muted,
      ).setOrigin(1, 0);

      this.text(
        x + layout.cardWidth - layout.padding,
        y + layout.rewardY,
        archiveConfig.rewardLabel,
        sizes.cardBadge,
        unlocked ? palette.shard : palette.muted,
      ).setOrigin(1, 0);
    });
  }

  private createRankRow(): void {
    const { layout, sizes } = archiveConfig;
    const rank = memoryRank(this.save);
    const max = memoryRankConfig.maxRanks;
    const centerX = this.scale.width / 2;
    const maxed = rank >= max;
    const label = maxed
      ? archiveConfig.memoryMaxLabel
      : replaceTokens(
          [
            memoryRankConfig.label,
            archiveConfig.memoryRankTemplate,
            archiveConfig.memoryCostTemplate,
            archiveConfig.memoryEffectTemplate,
          ].join(archiveConfig.separator),
          {
            rank: String(rank),
            max: String(max),
            cost: String(memoryRankConfig.costPerRank),
            power: powerLabel(memoryRankConfig.powerPerRank),
          },
        );
    const affordable = this.save.meta.memory >= memoryRankConfig.costPerRank;
    const color = maxed ? palette.muted : affordable ? palette.echo : palette.muted;
    const frame = this.add
      .rectangle(centerX, layout.memoryY, 760, 34, toColor(color), maxed ? 0.05 : 0.1)
      .setStrokeStyle(1, toColor(color), maxed ? 0.4 : 0.9);

    this.text(centerX, layout.memoryY, label, sizes.footer, color).setOrigin(0.5);

    if (!maxed) {
      frame.setInteractive({ useHandCursor: true });
      frame.on('pointerover', () => frame.setFillStyle(toColor(color), 0.2));
      frame.on('pointerout', () => frame.setFillStyle(toColor(color), 0.1));
      frame.on('pointerdown', () => this.buyRank());
    }

    this.statusText = this.text(centerX, layout.statusY, '', sizes.footer, palette.text).setOrigin(
      0.5,
    );
  }

  private createFooter(): void {
    this.text(
      this.scale.width / 2,
      archiveConfig.layout.hintY,
      archiveConfig.hint,
      archiveConfig.sizes.hint,
      palette.muted,
    ).setOrigin(0.5);
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('ArchiveScene needs the keyboard input plugin');
    }

    const key = (code: number): Phaser.Input.Keyboard.Key => keyboard.addKey(code);

    this.rankKey = key(Phaser.Input.Keyboard.KeyCodes.M);
    this.exitKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.R),
      key(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  override update(): void {
    if (this.exitKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.scene.start(SceneKey.Hub, {});
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.rankKey)) {
      this.buyRank();
    }
  }

  private buyRank(): void {
    const result = buyMemoryRank(this.save);

    if (!result.bought) {
      this.setStatus(
        result.reason === 'max-rank'
          ? archiveConfig.memoryMaxLabel
          : replaceTokens(archiveConfig.memoryPoorTemplate, {
              cost: String(memoryRankConfig.costPerRank),
            }),
        result.reason === 'max-rank' ? palette.muted : palette.danger,
      );
      return;
    }

    if (!writeSave(this.storage, result.save)) {
      this.setStatus(archiveConfig.saveFailedLabel, palette.danger);
      return;
    }

    this.scene.restart({ bought: true });
  }

  private setStatus(value: string, color: string): void {
    this.statusText.setText(value).setColor(color);
  }
}

/** "0.1" and "0.3" without floating-point tails. */
function powerLabel(value: number): string {
  return value.toFixed(1);
}

/** Fill `{token}` slots in a copy template. */
function replaceTokens(template: string, tokens: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, token: string) => tokens[token] ?? match);
}
