import Phaser from 'phaser';
import { stagingConfig } from '../data/staging';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { createStagingState, restAtStaging, stagingHealAmount } from '../sim/run';
import type { StagingState } from '../sim/run';

const TITLE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.prompt}px`,
  color: palette.echo,
};

const SUBTITLE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.subtitle}px`,
  color: palette.text,
};

const MUTED_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.hud}px`,
  color: palette.muted,
};

const ROW_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.hud}px`,
  color: palette.text,
};

const KEY_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.subtitle}px`,
  color: palette.echo,
};

export interface StagingSceneData {
  readonly hp?: number;
  readonly maxHp?: number;
  readonly shards?: number;
  readonly weaponIds?: readonly WeaponId[];
}

/**
 * Safe room between biomes.
 *
 * The prototype ships one biome, so this is also the end-of-biome summary:
 * it shows what the run earned, offers one paid rest and starts a fresh run.
 * Weapon ids ride along for the summary and can seed a later biome transition.
 */
export class StagingScene extends Phaser.Scene {
  private state!: StagingState;
  private weaponIds: readonly WeaponId[] = [];
  private hpValue!: Phaser.GameObjects.Text;
  private shardsValue!: Phaser.GameObjects.Text;
  private restText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private restKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private messageTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super({ key: SceneKey.Staging });
  }

  create(data: StagingSceneData = {}): void {
    const { width } = this.scale;

    this.cameras.main.setBackgroundColor(palette.bg);
    this.state = createStagingState(data.hp ?? 100, data.maxHp ?? 100, data.shards ?? 0);
    this.weaponIds = data.weaponIds ?? [];

    this.add.text(width / 2, 82, stagingConfig.title, TITLE_STYLE).setOrigin(0.5);

    this.add.text(width / 2, 136, stagingConfig.subtitle, SUBTITLE_STYLE).setOrigin(0.5);

    this.add.text(width / 2, 174, stagingConfig.bossDefeated, MUTED_STYLE).setOrigin(0.5);

    this.createCampfire(width / 2, stagingConfig.campfireY);
    this.createPanel(width / 2);
    this.createActions(width / 2);
    this.renderStats();

    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('StagingScene needs the keyboard input plugin');
    }

    this.restKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    this.restartKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
  }

  override update(): void {
    if (Phaser.Input.Keyboard.JustDown(this.restKey)) {
      this.rest();
    }

    if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
      this.scene.start(SceneKey.Game, {});
    }
  }

  private createCampfire(x: number, y: number): void {
    this.add.circle(x, y, 48, Phaser.Display.Color.HexStringToColor(palette.fire).color, 0.08);
    this.add.circle(x, y, 30, Phaser.Display.Color.HexStringToColor(palette.fire).color, 0.1);

    const graphics = this.add.graphics();

    graphics.lineStyle(5, Phaser.Display.Color.HexStringToColor(palette.steel).color, 0.9);
    graphics.lineBetween(x - 36, y + 30, x + 36, y + 24);
    graphics.lineBetween(x - 30, y + 24, x + 34, y + 34);

    const outer = this.add
      .triangle(
        x,
        y + 18,
        0,
        -46,
        28,
        24,
        -28,
        24,
        Phaser.Display.Color.HexStringToColor(palette.fire).color,
      )
      .setAlpha(0.85);
    const inner = this.add
      .triangle(
        x,
        y + 20,
        0,
        -28,
        16,
        18,
        -16,
        18,
        Phaser.Display.Color.HexStringToColor(palette.shard).color,
      )
      .setAlpha(0.95);

    this.tweens.add({
      targets: outer,
      scaleX: { from: 0.9, to: 1.08 },
      scaleY: { from: 0.95, to: 1.06 },
      alpha: { from: 0.75, to: 0.95 },
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.tweens.add({
      targets: inner,
      scaleX: { from: 1.05, to: 0.9 },
      scaleY: { from: 0.9, to: 1.05 },
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private createPanel(centerX: number): void {
    const width = stagingConfig.panelWidth;
    const height = stagingConfig.panelHeight;
    const left = centerX - width / 2;
    const top = stagingConfig.panelTop;
    const panel = this.add
      .rectangle(
        left,
        top,
        width,
        height,
        Phaser.Display.Color.HexStringToColor(palette.panel).color,
        0.98,
      )
      .setOrigin(0, 0)
      .setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(palette.line).color);

    const labelX = left + 28;
    const valueX = left + width - 28;
    const rows = 34;

    this.add.text(labelX, top + 24, stagingConfig.hpLabel, MUTED_STYLE);
    this.hpValue = this.add.text(valueX, top + 24, '', ROW_STYLE).setOrigin(1, 0);

    this.add.text(labelX, top + 24 + rows, stagingConfig.shardsLabel, MUTED_STYLE);
    this.shardsValue = this.add.text(valueX, top + 24 + rows, '', ROW_STYLE).setOrigin(1, 0);

    this.add.text(labelX, top + 24 + rows * 2, stagingConfig.depthLabel, MUTED_STYLE);
    this.add.text(valueX, top + 24 + rows * 2, stagingConfig.depthValue, ROW_STYLE).setOrigin(1, 0);

    this.add.text(labelX, top + 24 + rows * 3, stagingConfig.weaponsLabel, MUTED_STYLE);
    this.add
      .text(labelX, top + 24 + rows * 3 + stagingConfig.weaponsLineGap, this.weaponLabel(), {
        ...ROW_STYLE,
        fontSize: `${uiFont.sizes.debug}px`,
      })
      .setOrigin(0, 0)
      .setWordWrapWidth(width - 56, true)
      .setLineSpacing(stagingConfig.weaponsLineSpacing);

    panel.setDepth(0);
  }

  private createActions(centerX: number): void {
    this.restText = this.add.text(centerX, 540, '', KEY_STYLE).setOrigin(0.5);

    this.messageText = this.add
      .text(centerX, 580, '', { ...KEY_STYLE, color: palette.heal })
      .setOrigin(0.5)
      .setVisible(false);

    this.add.text(centerX, 626, stagingConfig.newRunHint, MUTED_STYLE).setOrigin(0.5);
  }

  private rest(): void {
    const before = this.state;
    const next = restAtStaging(before);

    if (next === before) {
      return;
    }

    this.state = next;
    this.renderStats();
    this.flashMessage(`ОТДЫХ: +${Math.ceil(next.hp - before.hp)} HP`);
  }

  private renderStats(): void {
    const hp = Math.ceil(this.state.hp);
    const maxHp = Math.ceil(this.state.maxHp);

    this.hpValue.setText(`${hp}/${maxHp}`);
    this.shardsValue.setText(String(this.state.shards));

    if (this.state.rested) {
      this.restText.setText(stagingConfig.restUsed).setColor(palette.muted);
      return;
    }

    if (this.state.hp >= this.state.maxHp) {
      this.restText.setText(stagingConfig.restFull).setColor(palette.muted);
      return;
    }

    if (this.state.shards < stagingConfig.healCost) {
      this.restText.setText(stagingConfig.restNoShards).setColor(palette.muted);
      return;
    }

    const heal = stagingHealAmount(this.state.maxHp);

    this.restText
      .setText(
        `[1] ${stagingConfig.restLabel}: +${heal} ${stagingConfig.hpLabel} (${stagingConfig.healCost} ${stagingConfig.shardsCostLabel})`,
      )
      .setColor(palette.echo);
  }

  private weaponLabel(): string {
    if (this.weaponIds.length === 0) {
      return stagingConfig.noWeapons;
    }

    return this.weaponIds.map((id) => weaponDefinitions[id].name).join(' • ');
  }

  private flashMessage(text: string): void {
    this.messageTween?.stop();
    this.messageText.setText(text).setAlpha(1).setVisible(true);
    this.messageTween = this.tweens.add({
      targets: this.messageText,
      alpha: 0,
      delay: 700,
      duration: 500,
      onComplete: () => this.messageText.setVisible(false),
    });
  }
}
