import Phaser from 'phaser';
import { abilityDefinitions } from '../data/abilities';
import { hud } from '../data/hud';
import { palette } from '../data/palette';
import { resonanceUi } from '../data/resonance';
import { tagPaletteKeys } from '../data/tags';
import { uiFont } from '../data/typography';
import type { World } from '../sim/world';
import { formatClock } from '../ui/format';

const HUD_DEPTH = 50;

const colors = {
  danger: Phaser.Display.Color.HexStringToColor(palette.danger).color,
  panel: Phaser.Display.Color.HexStringToColor(palette.line).color,
  shard: Phaser.Display.Color.HexStringToColor(palette.shard).color,
};

const HP_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.hud}px`,
  color: palette.text,
};

const SHARD_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.hud}px`,
  color: palette.shard,
};

const TIMER_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.subtitle}px`,
  color: palette.text,
};

/**
 * Combat HUD: HP, collected shards and the room countdown.
 *
 * Everything is pinned to the camera (`setScrollFactor(0)`) and updated by
 * copying values out of the simulation; the HUD never owns game state. Text
 * objects are only rewritten when their string actually changes, because Phaser
 * re-renders the whole text texture on `setText`.
 */
export class Hud {
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly shardText: Phaser.GameObjects.Text;
  private readonly timerText: Phaser.GameObjects.Text;
  private readonly resonanceText: Phaser.GameObjects.Text;
  private readonly abilityText: Phaser.GameObjects.Text;
  private readonly reviveText: Phaser.GameObjects.Text;
  private readonly hpBarFill: Phaser.GameObjects.Rectangle;

  private lastHpText = '';
  private lastShardText = '';
  private lastTimerText = '';
  private lastResonanceText = '';
  private lastAbilityText = '';
  private lastReviveText = '';
  private lastBarRatio = -1;

  constructor(scene: Phaser.Scene) {
    const width = scene.scale.width;
    const barY = hud.margin + hud.barOffsetY;
    const resonanceY = barY + hud.barHeight + hud.resonanceOffsetY;
    const abilityY = resonanceY + hud.abilityOffsetY;
    const reviveY = abilityY + hud.reviveOffsetY;

    this.hpText = scene.add
      .text(hud.margin, hud.margin, '', HP_STYLE)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);

    scene.add
      .rectangle(hud.margin, barY, hud.barWidth, hud.barHeight, colors.panel)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);

    this.hpBarFill = scene.add
      .rectangle(hud.margin, barY, hud.barWidth, hud.barHeight, colors.danger)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH + 1);

    this.timerText = scene.add
      .text(width / 2, hud.margin, '', TIMER_STYLE)
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);

    this.shardText = scene.add
      .text(width - hud.margin, hud.margin, '', SHARD_STYLE)
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);

    this.resonanceText = scene.add
      .text(hud.margin, resonanceY, '', {
        fontFamily: uiFont.stack,
        fontSize: `${uiFont.sizes.hud}px`,
        color: palette.text,
      })
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH)
      .setVisible(false);

    this.abilityText = scene.add
      .text(hud.margin, abilityY, '', {
        fontFamily: uiFont.stack,
        fontSize: `${uiFont.sizes.hud}px`,
        color: palette.muted,
      })
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);

    this.reviveText = scene.add
      .text(hud.margin, reviveY, '', {
        fontFamily: uiFont.stack,
        fontSize: `${uiFont.sizes.hud}px`,
        color: palette.heal,
      })
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH)
      .setVisible(false);
  }

  update(world: World): void {
    const player = world.player;

    if (player !== null) {
      const hp = Math.max(0, Math.ceil(player.entity.hp));
      const maxHp = Math.max(1, Math.ceil(player.entity.maxHp));
      const hpText = `${hud.hpLabel} ${hp}/${maxHp}`;

      if (hpText !== this.lastHpText) {
        this.hpText.setText(hpText);
        this.lastHpText = hpText;
      }

      const ratio =
        player.entity.maxHp > 0
          ? Math.min(1, Math.max(0, player.entity.hp / player.entity.maxHp))
          : 0;

      if (ratio !== this.lastBarRatio) {
        this.hpBarFill.setVisible(ratio > 0);
        this.hpBarFill.setDisplaySize(hud.barWidth * ratio, hud.barHeight);
        this.lastBarRatio = ratio;
      }

      const ability = abilityDefinitions[player.abilityId];
      const cooling = player.abilityCooldownFor > 0;
      const shield =
        player.shieldFor > 0 && player.shieldHp > 0
          ? `${hud.separator}${hud.shieldLabel} ${Math.ceil(player.shieldHp)}`
          : '';
      const abilityText =
        `${hud.abilityKeyLabel}${hud.separator}${ability.name}${hud.separator}` +
        `${cooling ? player.abilityCooldownFor.toFixed(1) : hud.abilityReady}${shield}`;

      if (abilityText !== this.lastAbilityText) {
        this.lastAbilityText = abilityText;
        this.abilityText
          .setText(abilityText)
          .setColor(cooling ? palette.muted : palette[ability.color]);
      }

      const reviveText = player.revives > 0 ? `${hud.reviveLabel} ${player.revives}` : '';

      if (reviveText !== this.lastReviveText) {
        this.lastReviveText = reviveText;
        this.reviveText.setText(reviveText).setVisible(reviveText !== '');
      }
    }

    const shardText = `${hud.shardsLabel} ${world.shardsCollected}`;

    if (shardText !== this.lastShardText) {
      this.shardText.setText(shardText);
      this.lastShardText = shardText;
    }

    const timerText = formatClock(world.roomTimeLeft);

    if (timerText !== this.lastTimerText) {
      this.timerText.setText(timerText);
      this.lastTimerText = timerText;
    }

    const resonance = world.resonance;
    const resonanceText =
      resonance === null
        ? ''
        : `${resonanceUi.label}${resonanceUi.separator}${resonance.definition.name}`;

    if (resonanceText !== this.lastResonanceText) {
      this.lastResonanceText = resonanceText;

      if (resonance === null) {
        this.resonanceText.setVisible(false);
      } else {
        this.resonanceText
          .setText(resonanceText)
          .setColor(palette[tagPaletteKeys[resonance.tag]])
          .setVisible(true);
      }
    }

    const bossActive = world.boss !== null && world.boss.enemy.entity.active;

    if (this.timerText.visible === bossActive) {
      this.timerText.setVisible(!bossActive);
    }
  }

  /** Hide the countdown for screens that no longer update the HUD. */
  hideTimer(): void {
    this.timerText.setVisible(false);
  }
}
