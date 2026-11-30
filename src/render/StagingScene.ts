import Phaser from 'phaser';
import type { AchievementDefinition } from '../data/achievements';
import { biomeDefinitions, biomeOrder } from '../data/biomes';
import type { BiomeId } from '../data/biomes';
import { characterDefinitions } from '../data/characters';
import type { CharacterId } from '../data/characters';
import { enemyDefinitions } from '../data/enemies';
import type { EchoSnapshot } from '../data/echo';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import { normalizeSeed, seedConfig } from '../data/seed';
import { stagingConfig } from '../data/staging';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { recordAchievements } from '../meta/achievements';
import type { RunSummary } from '../meta/achievements';
import { loadSave, writeSave } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';
import type { StatBlock } from '../sim/stat-block';
import {
  biomeIdForRoom,
  createStagingState,
  restAtStaging,
  runStructure,
  stagingHealAmount,
} from '../sim/run';
import type { StagingState } from '../sim/run';
import type { TagCounter } from '../sim/tags';
import { isBotEnabled } from '../ui/dev-flags';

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
  /** Live build carried into the next biome; absent on the final stop. */
  readonly stats?: StatBlock;
  readonly tags?: TagCounter;
  readonly upgradeIds?: readonly string[];
  readonly echo?: EchoSnapshot | null;
  readonly metaNodes?: readonly string[];
  /** Bought "Deepen Memory" ranks, carried into the next biome. */
  readonly memoryRanks?: number;
  /** Run seed, carried so every biome uses the same generation. */
  readonly seed?: number;
  /** Character carried through the run; the next room keeps the same body. */
  readonly characterId?: CharacterId;
  /** Second Wind charges left when the player leaves this stop. */
  readonly revivesLeft?: number;
  /** First-kill Memory paid by the boss that opened this stop. */
  readonly memoryGained?: number;
  /** Characters unlocked by that boss kill. */
  readonly unlockedCharacters?: readonly CharacterId[];
  /** Run facts used by the achievement check at this checkpoint. */
  readonly withEcho?: boolean;
  readonly resonance?: boolean;
  /** First room of the next biome; absent when the run is over. */
  readonly nextRoomIndex?: number;
  readonly bossesDefeated?: number;
  /** Biome just cleared, used by the heading. */
  readonly clearedBiomeId?: BiomeId;
  /** Biome ahead; derived from `nextRoomIndex` when omitted. */
  readonly nextBiomeId?: BiomeId;
}

interface CarriedBuild {
  readonly stats?: StatBlock;
  readonly tags?: TagCounter;
  readonly upgradeIds: readonly string[];
  readonly echo?: EchoSnapshot | null;
  readonly metaNodes?: readonly string[];
  readonly memoryRanks?: number;
  readonly seed: number;
  readonly characterId?: CharacterId;
  readonly revivesLeft: number;
  readonly memoryGained: number;
  readonly unlockedCharacters: readonly CharacterId[];
  readonly bossesDefeated: number;
  readonly withEcho: boolean;
  readonly resonance: boolean;
}

/**
 * Safe room between biomes.
 *
 * It appears after every biome boss. With two biomes it sits between them and
 * offers a paid rest plus a continuation into the next biome; after the final
 * boss it is the end-of-run rest stop. Leaving with `R` always returns to the
 * hub, which abandons an unfinished run.
 */
export class StagingScene extends Phaser.Scene {
  private state!: StagingState;
  private weaponIds: readonly WeaponId[] = [];
  private build: CarriedBuild = {
    upgradeIds: [],
    revivesLeft: 0,
    memoryGained: 0,
    unlockedCharacters: [],
    bossesDefeated: 0,
    withEcho: false,
    resonance: false,
    seed: seedConfig.defaultSeed,
  };
  private achievementUnlocked: readonly AchievementDefinition[] = [];
  private achievementMemory = 0;
  private healBlocked = false;
  private nextRoomIndex: number | null = null;
  private nextBiomeId: BiomeId | null = null;
  private hpValue!: Phaser.GameObjects.Text;
  private shardsValue!: Phaser.GameObjects.Text;
  private restText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private restKeys: Phaser.Input.Keyboard.Key[] = [];
  private continueKeys: Phaser.Input.Keyboard.Key[] = [];
  private exitKeys: Phaser.Input.Keyboard.Key[] = [];
  private messageTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super({ key: SceneKey.Staging });
  }

  create(data: StagingSceneData = {}): void {
    const { width } = this.scale;

    this.cameras.main.setBackgroundColor(palette.bg);
    this.state = createStagingState(data.hp ?? 100, data.maxHp ?? 100, data.shards ?? 0);
    this.weaponIds = data.weaponIds ?? [];
    this.build = {
      stats: data.stats,
      tags: data.tags,
      upgradeIds: data.upgradeIds ?? [],
      echo: data.echo,
      metaNodes: data.metaNodes,
      memoryRanks: data.memoryRanks,
      seed: normalizeSeed(data.seed),
      characterId: data.characterId,
      revivesLeft: data.revivesLeft ?? 0,
      memoryGained: data.memoryGained ?? 0,
      unlockedCharacters: data.unlockedCharacters ?? [],
      bossesDefeated: data.bossesDefeated ?? 0,
      withEcho: data.withEcho === true,
      resonance: data.resonance === true,
    };
    this.healBlocked = this.build.upgradeIds.includes('bloodPact');
    this.nextRoomIndex = data.nextRoomIndex ?? null;
    this.nextBiomeId =
      this.nextRoomIndex === null ? null : (data.nextBiomeId ?? biomeIdForRoom(this.nextRoomIndex));
    this.achievementUnlocked = [];
    this.achievementMemory = 0;
    this.payAchievements();

    const clearedBiomeId = data.clearedBiomeId ?? 'ruins';

    this.add.text(width / 2, 82, stagingConfig.title, TITLE_STYLE).setOrigin(0.5);
    this.add
      .text(width / 2, 136, this.biomeClearedLabel(clearedBiomeId), SUBTITLE_STYLE)
      .setOrigin(0.5);
    this.add
      .text(width / 2, 174, this.bossDefeatedLabel(clearedBiomeId), MUTED_STYLE)
      .setOrigin(0.5);

    if (
      this.build.memoryGained > 0 ||
      this.build.unlockedCharacters.length > 0 ||
      this.achievementUnlocked.length > 0
    ) {
      this.add
        .text(width / 2, 196, this.progressLabel(), {
          fontFamily: uiFont.stack,
          fontSize: `${uiFont.sizes.debug}px`,
          color: palette.shard,
        })
        .setOrigin(0.5);
    }

    this.createCampfire(width / 2, stagingConfig.campfireY);
    this.createPanel(width / 2);
    this.createActions(width / 2);
    this.renderStats();
    this.bindKeys();

    // An automated soak cannot press keys: rest if the shards allow it, then
    // continue into the next biome on the next tick.
    if (import.meta.env.DEV && isBotEnabled(window.location.search)) {
      this.time.delayedCall(0, () => {
        this.rest();
        this.continueRun();
      });
    }
  }

  override update(): void {
    if (this.restKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.rest();
    }

    if (this.continueKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.continueRun();
    }

    if (this.exitKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.scene.start(SceneKey.Hub, {});
    }
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('StagingScene needs the keyboard input plugin');
    }

    const key = (code: number): Phaser.Input.Keyboard.Key => keyboard.addKey(code);

    this.restKeys = [key(Phaser.Input.Keyboard.KeyCodes.ONE)];
    this.exitKeys = [key(Phaser.Input.Keyboard.KeyCodes.R)];
    this.continueKeys =
      this.nextRoomIndex === null
        ? []
        : [key(Phaser.Input.Keyboard.KeyCodes.SPACE), key(Phaser.Input.Keyboard.KeyCodes.ENTER)];
  }

  private biomeClearedLabel(biomeId: BiomeId): string {
    const biome = biomeDefinitions[biomeId];
    const index = biomeOrder.indexOf(biomeId) + 1;

    return replaceTokens(stagingConfig.biomeClearedTemplate, {
      index: String(Math.max(1, index)),
      name: biome.name,
    });
  }

  private bossDefeatedLabel(biomeId: BiomeId): string {
    const bossId = biomeDefinitions[biomeId].bossId;
    const title = bossId === null ? null : (enemyDefinitions[bossId].boss?.title ?? null);

    return title === null ? '' : replaceTokens(stagingConfig.bossDefeatedTemplate, { name: title });
  }

  /** "ПАМЯТЬ +1 · ДОСТИЖЕНИЯ +2 · ОТКРЫТ: НЕКРОМАНТ", only on fresh rewards. */
  private progressLabel(): string {
    const parts: string[] = [];
    const memory = this.build.memoryGained + this.achievementMemory;

    if (memory > 0) {
      parts.push(`${stagingConfig.memoryLabel} +${memory}`);
    }

    if (this.achievementUnlocked.length > 0) {
      parts.push(`${stagingConfig.achievementsLabel} +${this.achievementUnlocked.length}`);
    }

    if (this.build.unlockedCharacters.length > 0) {
      const names = this.build.unlockedCharacters
        .map((id) => characterDefinitions[id].name)
        .join(', ');

      parts.push(`${stagingConfig.unlockedLabel}: ${names}`);
    }

    return parts.join(stagingConfig.separator);
  }

  /**
   * Pay achievements reached by this checkpoint.
   *
   * The boss kill already paid Memory and saved it. Achievements are checked
   * here as well as on the run-end screen so leaving with `R` does not lose the
   * first-boss or first-depth achievement. The check is idempotent and does not
   * count a finished run; only the run-end screen does that.
   */
  private payAchievements(): void {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);
    const summary: RunSummary = {
      roomIndex: this.nextRoomIndex === null ? 0 : Math.max(0, this.nextRoomIndex - 1),
      bossesDefeated: this.build.bossesDefeated,
      victory: false,
      weaponIds: this.weaponIds,
      upgradeIds: this.build.upgradeIds,
      shards: this.state.shards,
      withEcho: this.build.withEcho,
      resonance: this.build.resonance,
    };
    const result = recordAchievements(save, summary, { countRun: false });

    this.achievementUnlocked = result.unlocked;
    this.achievementMemory = result.memoryGained;

    if (result.changed && !writeSave(storage, result.save)) {
      console.warn(
        '[achievements] storage is unavailable; the payout applies to this session only',
      );
    }
  }

  private continueLabel(): string {
    const biome = this.nextBiomeId === null ? null : biomeDefinitions[this.nextBiomeId];

    if (biome === null) {
      return stagingConfig.continueHintFallback;
    }

    return replaceTokens(stagingConfig.continueHintTemplate, {
      index: String(biomeOrder.indexOf(biome.id) + 1),
      name: biome.name,
    });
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
    this.add
      .text(
        valueX,
        top + 24 + rows * 2,
        `${runStructure.waveRoomsPerBiome} ${stagingConfig.depthRoomsSuffix}`,
        ROW_STYLE,
      )
      .setOrigin(1, 0);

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

    if (this.nextRoomIndex !== null) {
      this.add.text(centerX, 626, this.continueLabel(), KEY_STYLE).setOrigin(0.5);
      this.add.text(centerX, 662, stagingConfig.abandonHint, MUTED_STYLE).setOrigin(0.5);
      return;
    }

    this.add.text(centerX, 626, stagingConfig.newRunHint, MUTED_STYLE).setOrigin(0.5);
  }

  private rest(): void {
    if (this.healBlocked) {
      return;
    }

    const before = this.state;
    const next = restAtStaging(before);

    if (next === before) {
      return;
    }

    this.state = next;
    this.renderStats();
    this.flashMessage(`ОТДЫХ: +${Math.ceil(next.hp - before.hp)} HP`);
  }

  /**
   * Carry the build, HP and shards into the next biome.
   *
   * The rest may have changed HP and shards, so the current safe-room state is
   * what travels, not the values the scene received.
   */
  private continueRun(): void {
    if (this.nextRoomIndex === null) {
      return;
    }

    this.scene.start(SceneKey.Game, {
      stats: this.build.stats,
      tags: this.build.tags,
      weaponIds: this.weaponIds,
      upgradeIds: this.build.upgradeIds,
      hp: this.state.hp,
      shards: this.state.shards,
      roomIndex: this.nextRoomIndex,
      bossesDefeated: this.build.bossesDefeated,
      echo: this.build.echo,
      metaNodes: this.build.metaNodes,
      memoryRanks: this.build.memoryRanks,
      seed: this.build.seed,
      characterId: this.build.characterId,
      revivesLeft: this.build.revivesLeft,
    });
  }

  private renderStats(): void {
    const hp = Math.ceil(this.state.hp);
    const maxHp = Math.ceil(this.state.maxHp);

    this.hpValue.setText(`${hp}/${maxHp}`);
    this.shardsValue.setText(String(this.state.shards));

    if (this.healBlocked) {
      this.restText.setText(stagingConfig.restBlocked).setColor(palette.muted);
      return;
    }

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

/** Fill `{token}` slots in a copy template. */
function replaceTokens(template: string, tokens: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, token: string) => tokens[token] ?? match);
}
