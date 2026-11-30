import Phaser from 'phaser';
import {
  characterAbilityName,
  characterDefinitions,
  characterRoster,
  defaultCharacterId,
} from '../data/characters';
import type { CharacterDefinition, CharacterId } from '../data/characters';
import type { EchoSnapshot } from '../data/echo';
import { enemyDefinitions } from '../data/enemies';
import { hubConfig } from '../data/hub';
import { palette } from '../data/palette';
import { depthNumerals } from '../data/run-end';
import { SceneKey } from '../data/scenes';
import type { SaveData } from '../data/save';
import type { SeedMode } from '../data/seed';
import { tagLabels, tagPaletteKeys } from '../data/tags';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import { rememberHubSelection, resolveHubSelection } from '../meta/hub';
import { characterPrice, isCharacterUnlocked, purchaseCharacter } from '../meta/progress';
import { loadSave, writeSave } from '../meta/save';
import { rememberSeedMode, resolveRunSeed } from '../meta/seed';
import type { SaveStorage } from '../meta/save';
import { createLocalStorageSaveStorage } from '../meta/storage';
import { cheapestFirstNodeCost, hasOwnedNode } from '../meta/tree';
import { echoPower } from '../sim/echo';
import { dominantTag } from '../sim/tags';

interface CharacterCell {
  readonly definition: CharacterDefinition;
  readonly frame: Phaser.GameObjects.Rectangle;
  readonly name: Phaser.GameObjects.Text;
  readonly badge: Phaser.GameObjects.Text;
  readonly accent: number;
}

interface EchoCell {
  /** Index into the Echo slots; the last cell is the "no Echo" choice. */
  readonly index: number;
  readonly frame: Phaser.GameObjects.Rectangle;
  readonly accent: number;
  readonly selectable: boolean;
}

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Hub scene (task 3.6): pick a character and one Echo, then start a run.
 *
 * docs/02 section 6: "the player chooses one Echo in the hub before the run (or
 * no Echo)"; docs/02 section 12: the hub is where a run ends. The scene only
 * reads and renders the save: the selection rules live in `meta/hub.ts`, so the
 * run and the hub always agree on which ghost joins.
 *
 * The roster shows all four characters. Task 4.4 makes them all playable, but
 * the locked entries still show their unlock rule: Necromancer after the first
 * boss, Warden after the second, Pyromancer bought for Memory.
 */
export class HubScene extends Phaser.Scene {
  private storage!: SaveStorage;
  private save!: SaveData;
  private echoes: EchoSnapshot[] = [];
  private characterId: CharacterId = defaultCharacterId;
  /** Index into `echoes`, or null for the "no Echo" cell. */
  private echoIndex: number | null = null;
  private characterCells: CharacterCell[] = [];
  private echoCells: EchoCell[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private seedText!: Phaser.GameObjects.Text;
  private echoKeys: Phaser.Input.Keyboard.Key[] = [];
  private launchKeys: Phaser.Input.Keyboard.Key[] = [];
  private treeKey!: Phaser.Input.Keyboard.Key;
  private archiveKey!: Phaser.Input.Keyboard.Key;
  private altarKey!: Phaser.Input.Keyboard.Key;
  private settingsKey!: Phaser.Input.Keyboard.Key;
  private creditsKey!: Phaser.Input.Keyboard.Key;
  private seedKey!: Phaser.Input.Keyboard.Key;
  private launching = false;

  constructor() {
    super({ key: SceneKey.Hub });
  }

  create(data: { purchased?: CharacterId } = {}): void {
    this.storage = createLocalStorageSaveStorage();

    const { save } = loadSave(this.storage);

    this.save = save;
    this.echoes = [...save.echoes];
    this.characterCells = [];
    this.echoCells = [];
    this.launching = false;

    const selection = resolveHubSelection(save);

    this.characterId = selection.characterId;
    this.echoIndex = this.indexOfEcho(selection.echo);

    this.cameras.main.setBackgroundColor(palette.bg);
    this.createHeader();
    this.createCharacterCards();
    this.createEchoCards();
    this.createActions();
    this.bindKeys();
    this.renderSelection();

    if (data.purchased !== undefined) {
      const definition = characterDefinitions[data.purchased];

      this.statusText.setText(
        replaceTokens(hubConfig.purchaseDoneTemplate, { name: definition.name }),
      );
    }
  }

  override update(): void {
    this.echoKeys.forEach((key, index) => {
      if (Phaser.Input.Keyboard.JustDown(key)) {
        this.selectEchoCell(index);
      }
    });

    if (this.launchKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.launch();
    }

    if (Phaser.Input.Keyboard.JustDown(this.treeKey)) {
      this.openTree();
    }

    if (Phaser.Input.Keyboard.JustDown(this.archiveKey)) {
      this.openArchive();
    }

    if (Phaser.Input.Keyboard.JustDown(this.altarKey)) {
      this.openAltar();
    }

    if (Phaser.Input.Keyboard.JustDown(this.settingsKey)) {
      this.openSettings();
    }

    if (Phaser.Input.Keyboard.JustDown(this.creditsKey)) {
      this.openCredits();
    }

    if (Phaser.Input.Keyboard.JustDown(this.seedKey)) {
      this.toggleSeed();
    }
  }

  private indexOfEcho(echo: EchoSnapshot | null): number | null {
    if (echo === null) {
      return null;
    }

    const index = this.echoes.findIndex((stored) => stored.createdAt === echo.createdAt);

    return index >= 0 ? index : null;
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
    const { layout, sizes } = hubConfig;

    this.text(layout.titleX, layout.titleY, hubConfig.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      hubConfig.subtitle,
      sizes.subtitle,
      palette.muted,
    );

    this.text(
      layout.currencyX,
      layout.shardY,
      `${hubConfig.shardsLabel} ${this.save.meta.shards}`,
      sizes.currency,
      palette.shard,
    ).setOrigin(1, 0);

    // Memory is paid by the first kill of each boss (task 4.4).
    this.text(
      layout.currencyX,
      layout.memoryY,
      `${hubConfig.memoryLabel} ${this.save.meta.memory}`,
      sizes.currencySmall,
      palette.resonance,
    ).setOrigin(1, 0);

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(layout.dividerLeft, layout.dividerY, layout.dividerRight, layout.dividerY);

    this.text(
      layout.titleX,
      layout.characterLabelY,
      hubConfig.characterLabel,
      sizes.section,
      palette.muted,
    )
      .setLetterSpacing(4)
      .setOrigin(0, 1);

    this.text(layout.titleX, layout.echoLabelY, hubConfig.echoLabel, sizes.section, palette.muted)
      .setLetterSpacing(4)
      .setOrigin(0, 1);
  }

  private createFrame(
    x: number,
    top: number,
    width: number,
    height: number,
  ): Phaser.GameObjects.Rectangle {
    return this.add
      .rectangle(x, top, width, height, toColor(palette.panel), 0.98)
      .setOrigin(0.5, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.9);
  }

  private createCharacterCards(): void {
    const { layout, sizes } = hubConfig;
    const startX = layout.cardLeft + layout.characterWidth / 2;
    const step = layout.characterWidth + layout.cardGap;

    characterRoster.forEach((definition, index) => {
      const x = startX + index * step;
      const frame = this.createFrame(
        x,
        layout.characterTop,
        layout.characterWidth,
        layout.characterHeight,
      );
      const accent = toColor(palette[definition.color]);
      const unlocked = isCharacterUnlocked(this.save, definition.id);
      const price = characterPrice(definition.id);
      const name = this.text(
        x,
        layout.characterTop + layout.cardTitleOffset,
        definition.name,
        sizes.cardTitle,
        unlocked ? palette[definition.color] : palette.muted,
      ).setOrigin(0.5, 0);

      this.text(
        x,
        layout.characterTop + layout.cardLineOffset,
        `${hubConfig.abilityLabel}: ${characterAbilityName(definition.id)}`,
        sizes.cardLine,
        palette.muted,
      ).setOrigin(0.5, 0);

      this.text(
        x,
        layout.characterTop + layout.cardBodyOffset,
        definition.description,
        sizes.body,
        unlocked ? palette.text : palette.muted,
      )
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(layout.characterWidth - layout.padding * 2, true)
        .setLineSpacing(4);

      if (!unlocked) {
        this.text(
          x,
          layout.characterTop + layout.characterHeight - 10,
          this.requirementLabel(definition),
          sizes.body,
          price === null ? palette.muted : palette.shard,
        ).setOrigin(0.5, 1);
      }

      const badge = this.text(
        x + layout.characterWidth / 2 - layout.padding,
        layout.characterTop + layout.cardBadgeOffset,
        '',
        sizes.cardLine,
        palette.muted,
      ).setOrigin(1, 0);

      // Unlocked cards select; Memory cards also buy. Boss-locked cards stay
      // inert until the kill happens, but still show what is required.
      if (unlocked || price !== null) {
        frame.setInteractive({ useHandCursor: true });
        frame.on('pointerover', () => frame.setStrokeStyle(2, accent));
        frame.on('pointerout', () => this.renderSelection());
        frame.on('pointerdown', () => this.chooseCharacter(definition.id));
      }

      this.characterCells.push({ definition, frame, name, badge, accent });
    });
  }

  private requirementLabel(definition: CharacterDefinition): string {
    const unlock = definition.unlock;

    if (unlock.kind === 'memory') {
      const template =
        this.save.meta.memory >= unlock.cost
          ? hubConfig.unlockMemoryTemplate
          : hubConfig.unlockMemoryPoorTemplate;

      return replaceTokens(template, { cost: String(unlock.cost) });
    }

    if (unlock.kind === 'boss') {
      const boss = enemyDefinitions[unlock.bossId];
      const title = (boss as { boss?: { title?: string } }).boss?.title ?? boss.name;

      return replaceTokens(hubConfig.unlockBossTemplate, { name: title });
    }

    return '';
  }

  private createEchoCards(): void {
    const { layout, sizes } = hubConfig;
    const startX = layout.cardLeft + layout.characterWidth / 2;
    const step = layout.characterWidth + layout.cardGap;
    const noneIndex = hubConfig.choiceCells - 1;
    const wrapWidth = layout.characterWidth - layout.padding * 2;

    for (let index = 0; index < hubConfig.choiceCells; index += 1) {
      const x = startX + index * step;
      const top = layout.echoTop;
      const isNone = index === noneIndex;
      const echo = isNone ? undefined : this.echoes[index];
      const selectable = isNone || echo !== undefined;
      const frame = this.createFrame(x, top, layout.characterWidth, layout.echoHeight);
      const accent = echo ? this.echoAccent(echo) : toColor(palette.echo);

      this.text(
        x - layout.characterWidth / 2 + layout.padding,
        top + layout.cardKeyOffset,
        `[${index + 1}]`,
        sizes.key,
        selectable ? palette.echo : palette.muted,
      );

      if (echo !== undefined) {
        const tag = dominantTag(echo.tags);
        const power = echoPower(echo.depthReached).toFixed(1);
        const numeral =
          depthNumerals[Math.min(depthNumerals.length - 1, Math.max(0, echo.depthReached))];

        this.text(
          x,
          top + layout.cardTitleOffset,
          echo.name,
          sizes.cardTitle,
          palette.echo,
        ).setOrigin(0.5, 0);

        this.text(
          x,
          top + layout.cardLineOffset,
          `${hubConfig.depthLabel} ${numeral}${hubConfig.separator}${hubConfig.powerLabel} ${power}`,
          sizes.cardLine,
          palette.muted,
        ).setOrigin(0.5, 0);

        this.text(x, top + layout.cardBodyOffset, this.weaponLabel(echo), sizes.body, palette.text)
          .setOrigin(0.5, 0)
          .setAlign('center')
          .setWordWrapWidth(wrapWidth, true)
          .setLineSpacing(4);

        this.text(
          x,
          top + layout.echoHeight - layout.padding,
          tag ? tagLabels[tag] : hubConfig.noTag,
          sizes.cardLine,
          tag ? palette[tagPaletteKeys[tag]] : palette.muted,
        ).setOrigin(0.5, 1);
      } else if (isNone) {
        this.text(
          x,
          top + layout.cardTitleOffset,
          hubConfig.noneTitle,
          sizes.cardTitle,
          palette.echo,
        ).setOrigin(0.5, 0);

        this.text(x, top + layout.cardBodyOffset, hubConfig.noneBody, sizes.body, palette.muted)
          .setOrigin(0.5, 0)
          .setAlign('center')
          .setWordWrapWidth(wrapWidth, true)
          .setLineSpacing(4);
      } else {
        this.text(
          x,
          top + layout.cardTitleOffset,
          hubConfig.emptySlotTitle,
          sizes.cardTitle,
          palette.muted,
        ).setOrigin(0.5, 0);

        this.text(
          x,
          top + layout.cardBodyOffset,
          hubConfig.emptySlotBody,
          sizes.body,
          palette.muted,
        )
          .setOrigin(0.5, 0)
          .setAlign('center')
          .setWordWrapWidth(wrapWidth, true)
          .setLineSpacing(4);
      }

      if (selectable) {
        frame.setInteractive({ useHandCursor: true });
        frame.on('pointerover', () => frame.setStrokeStyle(2, accent));
        frame.on('pointerout', () => this.renderSelection());
        frame.on('pointerdown', () => this.selectEchoCell(index));
      }

      this.echoCells.push({ index, frame, accent, selectable });
    }
  }

  private createActions(): void {
    const { layout, sizes } = hubConfig;
    const centerX = this.scale.width / 2;
    const button = this.add
      .rectangle(
        centerX,
        layout.buttonY,
        layout.buttonWidth,
        layout.buttonHeight,
        toColor(palette.echo),
        0.12,
      )
      .setStrokeStyle(2, toColor(palette.echo))
      .setInteractive({ useHandCursor: true });

    button.on('pointerover', () => button.setFillStyle(toColor(palette.echo), 0.22));
    button.on('pointerout', () => button.setFillStyle(toColor(palette.echo), 0.12));
    button.on('pointerdown', () => this.launch());

    this.text(
      centerX,
      layout.buttonY,
      `${hubConfig.startLabel}${hubConfig.separator}[${hubConfig.startKey}]`,
      sizes.button,
      palette.echo,
    ).setOrigin(0.5);

    this.createSecondaryButton(
      layout.treeButtonX,
      `${hubConfig.treeLabel} [${hubConfig.treeKey}]`,
      palette.resonance,
      () => this.openTree(),
    );
    this.createSecondaryButton(
      layout.archiveButtonX,
      `${hubConfig.archiveLabel} [${hubConfig.archiveKey}]`,
      palette.echo,
      () => this.openArchive(),
    );
    this.createSecondaryButton(
      layout.altarButtonX,
      `${hubConfig.altarLabel} [${hubConfig.altarKey}]`,
      palette.shard,
      () => this.openAltar(),
    );
    this.createSecondaryButton(
      layout.settingsButtonX,
      `${hubConfig.settingsLabel} [${hubConfig.settingsKey}]`,
      palette.text,
      () => this.openSettings(),
    );
    this.createSecondaryButton(
      layout.creditsButtonX,
      `${hubConfig.creditsLabel} [${hubConfig.creditsKey}]`,
      palette.heal,
      () => this.openCredits(),
    );

    this.text(centerX, layout.hintY, hubConfig.hint, sizes.hint, palette.muted).setOrigin(0.5);

    if (this.echoes.length === 0) {
      this.text(
        centerX,
        layout.echoHintY,
        hubConfig.noEchoHint,
        sizes.hint,
        palette.muted,
      ).setOrigin(0.5);
    }

    if (!hasOwnedNode(this.save) && this.save.meta.shards >= cheapestFirstNodeCost()) {
      this.text(
        centerX,
        layout.firstNodeHintY,
        hubConfig.firstNodeHint,
        sizes.hint,
        palette.heal,
      ).setOrigin(0.5);
    }

    this.seedText = this.text(
      centerX,
      layout.seedY,
      this.seedLine(),
      sizes.seed,
      palette.resonance,
    ).setOrigin(0.5);

    this.statusText = this.text(centerX, layout.statusY, '', sizes.status, palette.text).setOrigin(
      0.5,
    );
  }

  /** "СИД ДНЯ 2026-11-29 · 4246269362 · [D] СТАНДАРТ" or the standard line. */
  private seedLine(): string {
    const resolved = resolveRunSeed(this.save.hub, new Date());

    if (resolved.mode === 'daily') {
      return replaceTokens(hubConfig.seedDailyTemplate, {
        date: resolved.dateKey ?? '',
        seed: String(resolved.seed),
      });
    }

    return replaceTokens(hubConfig.seedStandardTemplate, { seed: String(resolved.seed) });
  }

  /**
   * Switch between the standard seed and the UTC seed of the day.
   *
   * Only the mode is written: the number is derived again from the date on the
   * next hub visit, so a saved "daily" follows midnight instead of freezing on
   * the day it was enabled.
   */
  private toggleSeed(): void {
    if (this.launching) {
      return;
    }

    const next: SeedMode = this.save.hub.seedMode === 'daily' ? 'default' : 'daily';
    const updated = rememberSeedMode(this.save, next);

    if (!writeSave(this.storage, updated)) {
      this.statusText.setText(hubConfig.seedSaveFailed);
      return;
    }

    this.save = updated;
    this.seedText.setText(this.seedLine());
    this.statusText.setText(next === 'daily' ? hubConfig.seedDailyOn : hubConfig.seedStandardOn);
  }

  /** One button of the secondary row under the primary start button. */
  private createSecondaryButton(x: number, label: string, color: string, action: () => void): void {
    const { layout, sizes } = hubConfig;
    const fill = toColor(color);
    const frame = this.add
      .rectangle(x, layout.secondaryY, layout.secondaryWidth, layout.secondaryHeight, fill, 0.1)
      .setStrokeStyle(2, fill)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerover', () => frame.setFillStyle(fill, 0.2));
    frame.on('pointerout', () => frame.setFillStyle(fill, 0.1));
    frame.on('pointerdown', action);

    this.text(x, layout.secondaryY, label, sizes.status, color).setOrigin(0.5);
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('HubScene needs the keyboard input plugin');
    }

    const numberKeys = [
      Phaser.Input.Keyboard.KeyCodes.ONE,
      Phaser.Input.Keyboard.KeyCodes.TWO,
      Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.FOUR,
    ];

    this.echoKeys = numberKeys.slice(0, hubConfig.choiceCells).map((code) => keyboard.addKey(code));
    this.launchKeys = [
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
    ];
    this.treeKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T);
    this.archiveKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
    this.altarKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.settingsKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.creditsKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.I);
    this.seedKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
  }

  /** Open the permanent upgrade tree; it reads and writes the same save. */
  private openTree(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;
    this.scene.start(SceneKey.Meta, {});
  }

  /** Open the archive of achievements and the Memory rank purchase. */
  private openArchive(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;
    this.scene.start(SceneKey.Archive, {});
  }

  /** Open the Altar, where spare Echoes are melted into shards. */
  private openAltar(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;
    this.scene.start(SceneKey.Altar, {});
  }

  /** Open the sound settings: volumes, mute and a preview of the theme. */
  private openSettings(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;
    this.scene.start(SceneKey.Settings, {});
  }

  /** Open the credits and licences screen. */
  private openCredits(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;
    this.scene.start(SceneKey.Credits, {});
  }

  private chooseCharacter(id: CharacterId): void {
    if (isCharacterUnlocked(this.save, id)) {
      this.characterId = id;
      this.renderSelection();
      return;
    }

    const price = characterPrice(id);

    if (price === null) {
      return;
    }

    const result = purchaseCharacter(this.save, id);

    if (!result.purchased) {
      this.statusText.setText(
        replaceTokens(hubConfig.purchaseFailedTemplate, { cost: String(price) }),
      );
      return;
    }

    if (!writeSave(this.storage, result.save)) {
      this.statusText.setText(hubConfig.saveFailedLabel);
      return;
    }

    this.launching = true;
    this.scene.restart({ purchased: id });
  }

  private selectEchoCell(index: number): void {
    if (index === hubConfig.choiceCells - 1) {
      this.echoIndex = null;
      this.renderSelection();
      return;
    }

    if (index < 0 || index >= this.echoes.length) {
      return;
    }

    this.echoIndex = index;
    this.renderSelection();
  }

  private renderSelection(): void {
    for (const cell of this.characterCells) {
      const selected = cell.definition.id === this.characterId;
      const unlocked = isCharacterUnlocked(this.save, cell.definition.id);
      const accent = unlocked ? cell.accent : toColor(palette.line);

      cell.frame.setStrokeStyle(selected ? 3 : 1, selected ? toColor(palette.echo) : accent, 1);
      cell.name.setColor(
        selected ? palette.echo : unlocked ? palette[cell.definition.color] : palette.muted,
      );
      cell.badge.setText(
        selected ? hubConfig.selectedLabel : unlocked ? '' : hubConfig.lockedLabel,
      );
      cell.badge.setColor(selected ? palette.echo : palette.muted);
    }

    const noneIndex = hubConfig.choiceCells - 1;

    for (const cell of this.echoCells) {
      if (!cell.selectable) {
        cell.frame.setStrokeStyle(1, toColor(palette.line), 0.6);
        continue;
      }

      const selected =
        this.echoIndex === null ? cell.index === noneIndex : cell.index === this.echoIndex;

      cell.frame.setStrokeStyle(
        selected ? 3 : 1,
        selected ? toColor(palette.echo) : cell.accent,
        selected ? 1 : 0.75,
      );
    }

    const character = characterDefinitions[this.characterId];
    const echoName =
      this.echoIndex === null
        ? hubConfig.noneTitle
        : (this.echoes[this.echoIndex]?.name ?? hubConfig.noneTitle);

    this.statusText.setText(
      `${hubConfig.runCharacterLabel}: ${character.name}${hubConfig.separator}${echoName}`,
    );
  }

  private echoAccent(echo: EchoSnapshot): number {
    const tag = dominantTag(echo.tags);

    return toColor(tag ? palette[tagPaletteKeys[tag]] : palette.echo);
  }

  private weaponLabel(echo: EchoSnapshot): string {
    if (echo.weapons.length === 0) {
      return hubConfig.noWeapons;
    }

    return echo.weapons.map((id) => weaponDefinitions[id].name).join(hubConfig.separator);
  }

  /**
   * Save the pick and start the run.
   *
   * The Echo snapshot travels through the scene data as well, so the run uses
   * the click even when storage is unavailable and the write failed; the save
   * only makes the same pick survive a reload.
   */
  private launch(): void {
    if (this.launching) {
      return;
    }

    this.launching = true;

    const echo = this.echoIndex === null ? null : (this.echoes[this.echoIndex] ?? null);
    const updated = rememberHubSelection(this.save, {
      characterId: this.characterId,
      echoCreatedAt: echo?.createdAt ?? null,
    });

    if (!writeSave(this.storage, updated)) {
      console.warn('[hub] storage is unavailable; the pick applies to this run only');
    }

    this.scene.start(SceneKey.Game, {
      echo,
      characterId: this.characterId,
      memoryRanks: this.save.progress.memoryRanks,
      seed: resolveRunSeed(this.save.hub, new Date()).seed,
    });
  }
}

/** Fill `{token}` slots in a copy template. */
function replaceTokens(template: string, tokens: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, token: string) => tokens[token] ?? match);
}
