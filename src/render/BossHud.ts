import Phaser from 'phaser';
import { hud } from '../data/hud';
import { palette } from '../data/palette';
import { uiFont } from '../data/typography';
import type { World } from '../sim/world';

const BOSS_DEPTH = 52;

const colors = {
  danger: Phaser.Display.Color.HexStringToColor(palette.danger).color,
  line: Phaser.Display.Color.HexStringToColor(palette.line).color,
  muted: Phaser.Display.Color.HexStringToColor(palette.muted).color,
};

const TITLE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.hud}px`,
  color: palette.danger,
};

const PHASE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.debug}px`,
  color: palette.muted,
};

/**
 * Boss health bar and phase readout.
 *
 * Sits under the (hidden) room timer. It only reads `world.boss`; the boss
 * state itself lives in the simulation.
 */
export class BossHud {
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly phaseText: Phaser.GameObjects.Text;
  private readonly barFill: Phaser.GameObjects.Rectangle;
  private readonly barBackground: Phaser.GameObjects.Rectangle;
  private readonly ticks: Phaser.GameObjects.Rectangle[] = [];

  private lastVisible: boolean | null = null;
  private lastTitle = '';
  private lastPhase = '';
  private lastRatio = -1;

  constructor(scene: Phaser.Scene) {
    const width = scene.scale.width;
    const left = width / 2 - hud.bossBarWidth / 2;
    const barY = hud.bossBarOffsetY;

    this.titleText = scene.add
      .text(width / 2, hud.margin, '', TITLE_STYLE)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(BOSS_DEPTH);

    this.barBackground = scene.add
      .rectangle(left, barY, hud.bossBarWidth, hud.bossBarHeight, colors.line)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(BOSS_DEPTH);

    this.barFill = scene.add
      .rectangle(left, barY, hud.bossBarWidth, hud.bossBarHeight, colors.danger)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(BOSS_DEPTH + 1);

    for (const ratio of [1 / 3, 2 / 3]) {
      this.ticks.push(
        scene.add
          .rectangle(
            left + hud.bossBarWidth * ratio,
            barY,
            hud.bossTickWidth,
            hud.bossBarHeight,
            colors.muted,
          )
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(BOSS_DEPTH + 2),
      );
    }

    this.phaseText = scene.add
      .text(left + hud.bossBarWidth, barY + hud.bossBarHeight + 6, '', PHASE_STYLE)
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(BOSS_DEPTH);

    this.setVisible(false);
  }

  update(world: World): void {
    const boss = world.boss;
    const active = boss !== null && boss.enemy.entity.active;

    if (active !== this.lastVisible) {
      this.setVisible(active);
      this.lastVisible = active;
      this.lastTitle = '';
      this.lastPhase = '';
      this.lastRatio = -1;
    }

    if (!active || boss === null) {
      return;
    }

    if (boss.definition.title !== this.lastTitle) {
      this.titleText.setText(boss.definition.title);
      this.lastTitle = boss.definition.title;
    }

    const phase = `ФАЗА ${boss.phase}/${boss.definition.phases.length}`;

    if (phase !== this.lastPhase) {
      this.phaseText.setText(phase);
      this.lastPhase = phase;
    }

    const ratio =
      boss.enemy.entity.maxHp > 0
        ? Math.min(1, Math.max(0, boss.enemy.entity.hp / boss.enemy.entity.maxHp))
        : 0;

    if (ratio !== this.lastRatio) {
      this.barFill.setVisible(ratio > 0);
      this.barFill.setDisplaySize(hud.bossBarWidth * ratio, hud.bossBarHeight);
      this.lastRatio = ratio;
    }
  }

  hide(): void {
    this.setVisible(false);
    this.lastVisible = false;
  }

  private setVisible(visible: boolean): void {
    this.titleText.setVisible(visible);
    this.barBackground.setVisible(visible);
    this.barFill.setVisible(visible);
    this.phaseText.setVisible(visible);

    for (const tick of this.ticks) {
      tick.setVisible(visible);
    }
  }
}
