import Phaser from 'phaser';
import type { AchievementDefinition } from '../data/achievements';
import { characterDefinitions, defaultCharacterId } from '../data/characters';
import type { CharacterId } from '../data/characters';
import { echoConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import { palette } from '../data/palette';
import { runEndConfig } from '../data/run-end';
import type { RunOutcome } from '../data/run-end';
import { SceneKey } from '../data/scenes';
import { tagLabels, tagPaletteKeys } from '../data/tags';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import { recordAchievements } from '../meta/achievements';
import type { RunSummary } from '../meta/achievements';
import { addEcho, createEchoSnapshot } from '../meta/echo';
import { createEchoPreview } from '../meta/echo-preview';
import type { EchoPreview } from '../meta/echo-preview';
import { computeRunRewards, grantRunRewards } from '../meta/reward';
import type { RunRewards } from '../meta/reward';
import type { SaveData } from '../data/save';
import { loadSave, writeSave } from '../meta/save';
import type { SaveStorage } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';
import { cheapestFirstNodeCost, hasOwnedNode, metaRunBonuses } from '../meta/tree';
import { emptyTagCounts } from '../sim/tags';
import type { TagCounts } from '../sim/tags';

/** Everything the combat scene knows about the finished run. */
export interface RunEndSceneData {
  readonly outcome?: RunOutcome;
  /** Shards picked up during the run. */
  readonly shards?: number;
  /** Room the run ended in; the last room of the run is its final boss. */
  readonly roomIndex?: number;
  /** Bosses defeated this run (0..2); paid in the reward panel. */
  readonly bossesDefeated?: number;
  readonly weaponIds?: readonly WeaponId[];
  readonly upgradeIds?: readonly string[];
  readonly tags?: TagCounts;
  readonly hp?: number;
  readonly maxHp?: number;
  /** Character the run used; stored in the Echo snapshot. */
  readonly characterId?: CharacterId;
  /** Second Wind charges left after the run. */
  readonly revivesLeft?: number;
  /** First-kill Memory paid by the final boss (or an earlier one). */
  readonly memoryGained?: number;
  /** Characters unlocked by the boss kill that ended the run. */
  readonly unlockedCharacters?: readonly CharacterId[];
  /** Run facts used by the achievement payout. */
  readonly withEcho?: boolean;
  readonly resonance?: boolean;
}

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

function textStyle(size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: uiFont.stack, fontSize: `${size}px`, color };
}

/**
 * Run-end screen: death or victory, the payout and the birth of the Echo.
 *
 * docs/02 section 12 calls the Echo birth "the main pleasure moment", so the
 * screen is a scene of its own instead of a two-line overlay: it animates the
 * run's build collapsing into a new Echo, shows what the death brought and
 * stores both the meta shards and the Echo snapshot through the save layer.
 *
 * The snapshot itself is built in `meta/echo.ts`; this scene only supplies the
 * run data and renders the result, including the slot it landed in or the Echo
 * it pushed out.
 */
export class RunEndScene extends Phaser.Scene {
  private outcome: RunOutcome = 'death';
  private rewards!: RunRewards;
  private preview!: EchoPreview;
  private echoSnapshot!: EchoSnapshot;
  private metaShards = 0;
  private saved = false;
  private storedEcho = false;
  private echoSlot = 0;
  private evictedName: string | null = null;
  private storage!: SaveStorage;
  private tags: TagCounts = emptyTagCounts();
  private weaponIds: readonly WeaponId[] = [];
  private upgradeIds: readonly string[] = [];
  private runShards = 0;
  private hp = 100;
  private maxHp = 100;
  private bossesDefeated = 0;
  private characterId: CharacterId = defaultCharacterId;
  private revivesLeft = 0;
  private memoryGained = 0;
  private unlockedCharacters: readonly CharacterId[] = [];
  private roomIndex = 0;
  private withEcho = false;
  private resonance = false;
  private achievementUnlocked: readonly AchievementDefinition[] = [];
  private achievementMemory = 0;
  private orbitMarkers: Phaser.GameObjects.Rectangle[] = [];
  private echoCenter = { x: 0, y: 0 };
  private advanceKeys: Phaser.Input.Keyboard.Key[] = [];
  private restartKeys: Phaser.Input.Keyboard.Key[] = [];

  constructor() {
    super({ key: SceneKey.RunEnd });
  }

  create(data: RunEndSceneData = {}): void {
    this.outcome = data.outcome === 'victory' ? 'victory' : 'death';
    this.weaponIds = data.weaponIds ?? [];
    this.upgradeIds = data.upgradeIds ?? [];
    this.tags = data.tags ?? emptyTagCounts();
    this.runShards = data.shards ?? 0;
    this.hp = data.hp ?? 100;
    this.maxHp = data.maxHp ?? 100;
    this.bossesDefeated = data.bossesDefeated ?? (data.outcome === 'victory' ? 1 : 0);
    this.characterId = data.characterId ?? defaultCharacterId;
    this.revivesLeft = data.revivesLeft ?? 0;
    this.memoryGained = data.memoryGained ?? 0;
    this.unlockedCharacters = data.unlockedCharacters ?? [];
    this.withEcho = data.withEcho === true;
    this.resonance = data.resonance === true;
    this.achievementUnlocked = [];
    this.achievementMemory = 0;

    const roomIndex = data.roomIndex ?? 0;

    this.roomIndex = roomIndex;

    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);
    const bonuses = metaRunBonuses(save.meta.purchasedNodes);

    this.storage = storage;
    this.rewards = computeRunRewards({
      outcome: this.outcome,
      shardsCollected: this.runShards,
      roomIndex,
      bossesDefeated: this.bossesDefeated,
      shardMultiplier: bonuses.shardMultiplier,
      walletShards: save.meta.shards,
      guaranteeFirstNode: !hasOwnedNode(save),
      firstNodeCost: cheapestFirstNodeCost(),
    });
    this.preview = createEchoPreview({
      weaponIds: this.weaponIds,
      tags: this.tags,
      depthIndex: roomIndex,
    });
    this.echoSnapshot = createEchoSnapshot({
      weaponIds: this.weaponIds,
      upgradeIds: this.upgradeIds,
      tags: this.tags,
      depthIndex: roomIndex,
      createdAt: Date.now(),
      character: this.characterId,
    });

    const persisted = this.persistRun(save);

    this.metaShards = persisted.total;
    this.saved = persisted.saved;
    this.storedEcho = persisted.stored;
    this.echoSlot = persisted.echoSlot;
    this.evictedName = persisted.evicted?.name ?? null;

    this.cameras.main.setBackgroundColor(palette.void);

    const { width } = this.scale;
    const layout = runEndConfig.layout;

    this.createHeading(width);
    this.createSummaryPanel(width);
    this.createRewardPanel(width);
    this.createEchoBirth(width / 2, layout.echoY);
    this.createFooter(width);
    this.bindKeys();
  }

  override update(time: number): void {
    this.updateOrbit(time);

    if (this.advanceKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.advance();
      return;
    }

    if (this.restartKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.toHub();
    }
  }

  /**
   * Read the meta save, add the payout and the Echo, write it back once.
   *
   * Both changes go into the same document so a save can never contain shards
   * without the Echo that earned them (or the other way around). Never throws:
   * an unavailable storage reports `saved: false` and the screen says so.
   */
  private persistRun(save: SaveData): {
    total: number;
    saved: boolean;
    stored: boolean;
    echoSlot: number;
    evicted: EchoSnapshot | null;
  } {
    const summary: RunSummary = {
      roomIndex: this.roomIndex,
      bossesDefeated: this.bossesDefeated,
      victory: this.outcome === 'victory',
      weaponIds: this.weaponIds,
      upgradeIds: this.upgradeIds,
      shards: this.runShards,
      withEcho: this.withEcho,
      resonance: this.resonance,
    };
    const achieved = recordAchievements(save, summary, { countRun: true });
    const echoResult = addEcho(achieved.save.echoes, this.echoSnapshot);
    const rewarded = grantRunRewards(achieved.save, this.rewards);
    const updated: SaveData = { ...rewarded, echoes: [...echoResult.echoes] };

    this.achievementUnlocked = achieved.unlocked;
    this.achievementMemory = achieved.memoryGained;

    return {
      total: updated.meta.shards,
      saved: writeSave(this.storage, updated),
      stored: echoResult.stored,
      echoSlot: echoResult.stored ? updated.echoes.length : 0,
      evicted: echoResult.evicted,
    };
  }

  private createHeading(width: number): void {
    const death = this.outcome === 'death';

    this.add
      .text(
        width / 2,
        runEndConfig.layout.titleY,
        death ? runEndConfig.deathTitle : runEndConfig.victoryTitle,
        textStyle(uiFont.sizes.prompt, death ? palette.danger : palette.echo),
      )
      .setOrigin(0.5);

    this.add
      .text(
        width / 2,
        runEndConfig.layout.subtitleY,
        death ? runEndConfig.deathSubtitle : runEndConfig.victorySubtitle,
        textStyle(uiFont.sizes.hud, palette.muted),
      )
      .setOrigin(0.5);
  }

  private panelLefts(width: number): { left: number; right: number } {
    const layout = runEndConfig.layout;
    const total = layout.panelWidth * 2 + layout.panelGap;
    const left = (width - total) / 2;

    return { left, right: left + layout.panelWidth + layout.panelGap };
  }

  private createPanel(x: number, title: string): void {
    const layout = runEndConfig.layout;

    this.add
      .rectangle(
        x,
        layout.panelTop,
        layout.panelWidth,
        layout.panelHeight,
        toColor(palette.panel),
        0.98,
      )
      .setOrigin(0, 0)
      .setStrokeStyle(2, toColor(palette.line));

    this.add
      .text(
        x + layout.panelWidth / 2,
        layout.panelTop - layout.panelTitleOffset,
        title,
        textStyle(uiFont.sizes.debug, palette.muted),
      )
      .setOrigin(0.5);
  }

  private createSummaryPanel(width: number): void {
    const { left } = this.panelLefts(width);
    const layout = runEndConfig.layout;
    const labelX = left + 24;
    const valueX = left + layout.panelWidth - 24;
    const rowY = (index: number): number =>
      layout.panelTop + layout.rowTop + index * layout.rowHeight;
    const muted = textStyle(uiFont.sizes.hud, palette.muted);
    const value = textStyle(uiFont.sizes.hud, palette.text);

    this.createPanel(left, runEndConfig.summaryTitle);

    this.add.text(labelX, rowY(0), runEndConfig.depthLabel, muted);
    this.add.text(valueX, rowY(0), this.depthValue(), value).setOrigin(1, 0);

    this.add.text(labelX, rowY(1), runEndConfig.collectedLabel, muted);
    this.add
      .text(
        valueX,
        rowY(1),
        String(this.rewards.collected),
        textStyle(uiFont.sizes.hud, palette.shard),
      )
      .setOrigin(1, 0);

    this.add.text(labelX, rowY(2), runEndConfig.dominantTagLabel, muted);

    const tag = this.preview.dominantTag;

    this.add
      .text(
        valueX,
        rowY(2),
        tag ? tagLabels[tag] : runEndConfig.noTag,
        textStyle(uiFont.sizes.hud, tag ? palette[tagPaletteKeys[tag]] : palette.muted),
      )
      .setOrigin(1, 0);

    this.add.text(labelX, rowY(3), runEndConfig.weaponsLabel, muted);
    this.add
      .text(
        labelX,
        rowY(3) + layout.weaponsLineGap,
        this.weaponLabel(),
        textStyle(uiFont.sizes.debug, palette.text),
      )
      .setOrigin(0, 0)
      .setWordWrapWidth(layout.panelWidth - 48, true)
      .setLineSpacing(layout.weaponsLineSpacing);
  }

  private createRewardPanel(width: number): void {
    const { right } = this.panelLefts(width);
    const layout = runEndConfig.layout;
    const labelX = right + 24;
    const valueX = right + layout.panelWidth - 24;
    const muted = textStyle(uiFont.sizes.hud, palette.muted);
    const value = textStyle(uiFont.sizes.hud, palette.text);
    const hasMetaBonus = this.rewards.metaBonus > 0;
    const hasFirstNodeBonus = this.rewards.firstNodeBonus > 0;
    const extraRows = (hasMetaBonus ? 1 : 0) + (hasFirstNodeBonus ? 1 : 0);
    const rowStep = layout.rowHeight - layout.bonusRowShrink * extraRows;
    const rowY = (index: number): number => layout.panelTop + layout.rowTop + index * rowStep;
    let row = 0;

    const addRow = (label: string, text: string, style = value): void => {
      this.add.text(labelX, rowY(row), label, muted);
      this.add.text(valueX, rowY(row), text, style).setOrigin(1, 0);
      row += 1;
    };

    this.createPanel(right, runEndConfig.rewardTitle);

    addRow(runEndConfig.rewardCollectedLabel, String(this.rewards.collected));
    addRow(runEndConfig.rewardDepthLabel, String(this.rewards.depthBonus));
    addRow(
      runEndConfig.rewardBossLabel,
      String(this.rewards.bossBonus),
      this.rewards.bossBonus > 0 ? textStyle(uiFont.sizes.hud, palette.heal) : value,
    );

    if (hasMetaBonus) {
      addRow(
        runEndConfig.rewardMetaLabel,
        `+${this.rewards.metaBonus}`,
        textStyle(uiFont.sizes.hud, palette.resonance),
      );
    }

    if (hasFirstNodeBonus) {
      addRow(
        runEndConfig.rewardFirstNodeLabel,
        `+${this.rewards.firstNodeBonus}`,
        textStyle(uiFont.sizes.hud, palette.heal),
      );
    }

    addRow(
      runEndConfig.rewardTotalLabel,
      `+${this.rewards.total}`,
      textStyle(uiFont.sizes.hud, palette.shard),
    );
    addRow(
      runEndConfig.metaTotalLabel,
      String(this.metaShards),
      textStyle(uiFont.sizes.hud, palette.shard),
    );
  }

  private createEchoBirth(centerX: number, centerY: number): void {
    const anim = runEndConfig.animation;
    const layout = runEndConfig.layout;
    const echoColor = toColor(palette.echo);
    const textColor = toColor(palette.text);

    this.echoCenter = { x: centerX, y: centerY };

    this.add.circle(centerX, centerY, anim.startRadius * 0.62, echoColor, 0.025);
    this.add.circle(centerX, centerY, anim.startRadius * 0.34, echoColor, 0.04);

    for (let index = 0; index < anim.particleCount; index += 1) {
      const angle = (index / anim.particleCount) * Math.PI * 2;
      const radius = anim.startRadius * (0.8 + (index % 5) * 0.05);
      const particle = this.add
        .circle(
          centerX + Math.cos(angle) * radius,
          centerY + Math.sin(angle) * radius,
          anim.particleRadius,
          echoColor,
        )
        .setAlpha(0);

      this.tweens.add({
        targets: particle,
        x: centerX,
        y: centerY,
        alpha: { from: 0.9, to: 0.15 },
        delay: index * anim.particleDelayMs,
        duration: anim.convergeMs,
        ease: 'Cubic.easeIn',
      });
    }

    const flash = this.add
      .circle(centerX, centerY, anim.echoCoreRadius * 2, textColor, 0.9)
      .setScale(0.3)
      .setAlpha(0);

    this.tweens.add({
      targets: flash,
      scale: { from: 0.5, to: 9 },
      alpha: { from: 0.9, to: 0 },
      delay: anim.convergeMs,
      duration: anim.flashMs,
      ease: 'Quad.easeOut',
    });

    const ring = this.add
      .circle(centerX, centerY, anim.echoRingRadius, echoColor, 0.1)
      .setStrokeStyle(2, echoColor, 0.55)
      .setAlpha(0);
    const inner = this.add
      .circle(centerX, centerY, anim.echoInnerRadius, echoColor, 0.05)
      .setStrokeStyle(1, echoColor, 0.32)
      .setAlpha(0);
    const core = this.add.circle(centerX, centerY, anim.echoCoreRadius, textColor, 1).setAlpha(0);

    this.tweens.add({
      targets: [ring, inner, core],
      alpha: { from: 0, to: 1 },
      delay: anim.appearDelayMs,
      duration: anim.echoFadeMs,
    });

    this.tweens.add({
      targets: ring,
      scaleX: { from: 1, to: 1.1 },
      scaleY: { from: 1, to: 1.1 },
      delay: anim.appearDelayMs + anim.echoFadeMs,
      duration: anim.pulseMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.orbitMarkers = this.weaponIds.map((id) => {
      const definition = weaponDefinitions[id];
      const marker = this.add
        .rectangle(centerX, centerY, 14, 14, toColor(palette[definition.color]))
        .setStrokeStyle(1, textColor, 0.5)
        .setAlpha(0);

      this.tweens.add({
        targets: marker,
        alpha: { from: 0, to: 1 },
        delay: anim.orbitDelayMs,
        duration: anim.echoFadeMs,
      });

      return marker;
    });

    const born = this.add
      .text(
        centerX,
        layout.bornLabelY,
        this.echoStatusLabel(),
        textStyle(uiFont.sizes.debug, palette.muted),
      )
      .setOrigin(0.5)
      .setAlpha(0);
    const name = this.add
      .text(
        centerX,
        layout.nameY,
        this.echoSnapshot.name,
        textStyle(uiFont.sizes.subtitle, palette.echo),
      )
      .setOrigin(0.5)
      .setAlpha(0);

    this.tweens.add({
      targets: [born, name],
      alpha: { from: 0, to: 1 },
      delay: anim.nameDelayMs,
      duration: anim.echoFadeMs,
    });
  }

  private createFooter(width: number): void {
    const layout = runEndConfig.layout;

    this.add
      .text(
        width / 2,
        layout.savedY,
        this.saveStatusLabel(),
        textStyle(uiFont.sizes.debug, this.saved ? palette.heal : palette.danger),
      )
      .setOrigin(0.5);

    this.add
      .text(
        width / 2,
        layout.hintY,
        this.outcome === 'death' ? runEndConfig.deathHint : runEndConfig.victoryHint,
        textStyle(uiFont.sizes.hud, palette.echo),
      )
      .setOrigin(0.5);
  }

  /** "РОДИЛОСЬ ЭХО · СЛОТ 2 ИЗ 3" (or why the Echo did not fit). */
  private echoStatusLabel(): string {
    if (!this.saved) {
      return runEndConfig.echoBornLabel;
    }

    if (!this.storedEcho) {
      return `${runEndConfig.echoBornLabel}${runEndConfig.statusSeparator}${runEndConfig.echoTooWeakLabel}`;
    }

    return `${runEndConfig.echoBornLabel}${runEndConfig.statusSeparator}${runEndConfig.echoSlotLabel} ${this.echoSlot} ${runEndConfig.echoOf} ${echoConfig.maxSlots}`;
  }

  /** Save confirmation, with the evicted Echo and boss progress when present. */
  private saveStatusLabel(): string {
    if (!this.saved) {
      return runEndConfig.saveFailedLabel;
    }

    const parts: string[] = [runEndConfig.savedLabel];

    if (this.evictedName !== null) {
      parts.push(`${runEndConfig.evictedLabel}: ${this.evictedName}`);
    }

    const memory = this.memoryGained + this.achievementMemory;

    if (memory > 0) {
      parts.push(`${runEndConfig.memoryLabel} +${memory}`);
    }

    if (this.unlockedCharacters.length > 0) {
      const names = this.unlockedCharacters.map((id) => characterDefinitions[id].name).join(', ');

      parts.push(`${runEndConfig.unlockedLabel}: ${names}`);
    }

    if (this.achievementUnlocked.length === 1) {
      parts.push(
        `${runEndConfig.achievementLabel}: ${this.achievementUnlocked[0]?.name ?? ''}`.trim(),
      );
    } else if (this.achievementUnlocked.length > 1) {
      parts.push(`${runEndConfig.achievementsLabel} +${this.achievementUnlocked.length}`);
    }

    return parts.join(runEndConfig.statusSeparator);
  }

  private depthValue(): string {
    const total = runEndConfig.depthRoomsTotal;

    if (this.outcome === 'victory') {
      return runEndConfig.depthBossVictory;
    }

    if (this.preview.depthIndex >= total - 1) {
      return runEndConfig.depthBossFight;
    }

    return `${runEndConfig.depthRoomPrefix} ${this.preview.depthIndex + 1} ${runEndConfig.depthOf} ${total}`;
  }

  private weaponLabel(): string {
    if (this.weaponIds.length === 0) {
      return runEndConfig.noWeapons;
    }

    return this.weaponIds.map((id) => weaponDefinitions[id].name).join(' • ');
  }

  private updateOrbit(time: number): void {
    if (this.orbitMarkers.length === 0) {
      return;
    }

    const anim = runEndConfig.animation;
    const step = (Math.PI * 2) / this.orbitMarkers.length;
    const base = (time / 1000) * anim.orbitSpeed;
    const { x, y } = this.echoCenter;

    this.orbitMarkers.forEach((marker, index) => {
      const angle = base + index * step;

      marker.setPosition(
        x + Math.cos(angle) * anim.orbitRadius,
        y + Math.sin(angle) * anim.orbitRadius,
      );
    });
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('RunEndScene needs the keyboard input plugin');
    }

    const key = (code: number): Phaser.Input.Keyboard.Key => keyboard.addKey(code);
    const restartKeys = [Phaser.Input.Keyboard.KeyCodes.R];

    if (this.outcome === 'death') {
      this.advanceKeys = [
        key(Phaser.Input.Keyboard.KeyCodes.R),
        key(Phaser.Input.Keyboard.KeyCodes.SPACE),
        key(Phaser.Input.Keyboard.KeyCodes.ENTER),
      ];
      this.restartKeys = [];
      return;
    }

    this.advanceKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.SPACE),
      key(Phaser.Input.Keyboard.KeyCodes.ENTER),
    ];
    this.restartKeys = restartKeys.map(key);
  }

  private advance(): void {
    if (this.outcome === 'death') {
      this.toHub();
      return;
    }

    this.scene.start(SceneKey.Staging, {
      hp: this.hp,
      maxHp: this.maxHp,
      shards: this.runShards,
      weaponIds: this.weaponIds,
      characterId: this.characterId,
      revivesLeft: this.revivesLeft,
    });
  }

  /** The run is over: the hub is where the next one is built (task 3.6). */
  private toHub(): void {
    this.scene.start(SceneKey.Hub, {});
  }
}
