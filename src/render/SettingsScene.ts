import Phaser from 'phaser';
import { startMusic } from '../audio/music';
import type { MusicHandle } from '../audio/music';
import { createSfx } from '../audio/sfx';
import type { SfxHandle } from '../audio/sfx';
import { musicTracks } from '../data/music';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import type { SaveData } from '../data/save';
import type { EffectsSettings } from '../data/effect-settings';
import { toggleEffect } from '../data/effect-settings';
import type { AudioChannel, AudioSettings } from '../data/settings';
import {
  adjustVolume,
  effectiveVolume,
  formatVolume,
  toggleMute,
  volumeSegments,
} from '../data/settings';
import { settingsConfig } from '../data/settings-ui';
import { uiFont } from '../data/typography';
import { loadSave, resetSave } from '../meta/save';
import type { SaveStorage } from '../meta/save';
import { saveSettings } from '../meta/settings';
import { createLocalStorageSaveStorage } from '../meta/storage';

interface VolumeRow {
  readonly index: number;
  readonly channel: AudioChannel;
  readonly segments: Phaser.GameObjects.Rectangle[];
  readonly percent: Phaser.GameObjects.Text;
}

/** Music, effects, mute, screen shake, damage numbers, profile reset and back. */
const ROW_COUNT = 7;

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/**
 * Settings screen (tasks 5.1 and 5.2).
 *
 * Opened from the hub with `S`. Two ten-step volume sliders, a mute switch, two
 * effect toggles and a quiet preview of the Ruins theme make the effect of every
 * press audible or visible right away. Each change is written through
 * `meta/settings.ts`, so the choices survive a reload; if storage is unavailable
 * the screen keeps working for the session and says that the change was not
 * saved.
 */
export class SettingsScene extends Phaser.Scene {
  private storage!: SaveStorage;
  private save!: SaveData;
  private settings!: AudioSettings;
  private effects!: EffectsSettings;
  private sfx: SfxHandle | null = null;
  private music: MusicHandle | null = null;
  private selected = 0;
  private leaving = false;
  private volumeRows: VolumeRow[] = [];
  private selectionFrames: Phaser.GameObjects.Rectangle[] = [];
  private muteState!: Phaser.GameObjects.Text;
  private toggleStates: { key: keyof EffectsSettings; text: Phaser.GameObjects.Text }[] = [];
  private resetState!: Phaser.GameObjects.Text;
  private resetArmed = false;
  private resetTimer: Phaser.Time.TimerEvent | null = null;
  private statusText!: Phaser.GameObjects.Text;
  private noteText!: Phaser.GameObjects.Text;
  private upKeys: Phaser.Input.Keyboard.Key[] = [];
  private downKeys: Phaser.Input.Keyboard.Key[] = [];
  private leftKeys: Phaser.Input.Keyboard.Key[] = [];
  private rightKeys: Phaser.Input.Keyboard.Key[] = [];
  private muteKey!: Phaser.Input.Keyboard.Key;
  private exitKeys: Phaser.Input.Keyboard.Key[] = [];

  constructor() {
    super({ key: SceneKey.Settings });
  }

  create(): void {
    this.storage = createLocalStorageSaveStorage();

    const { save } = loadSave(this.storage);

    this.save = save;
    this.settings = { ...save.settings };
    this.effects = { ...save.effects };
    this.selected = 0;
    this.leaving = false;
    this.resetArmed = false;
    this.resetTimer = null;
    this.volumeRows = [];
    this.toggleStates = [];
    this.selectionFrames = [];
    this.cameras.main.setBackgroundColor(palette.bg);

    const sound = this.sound as Phaser.Sound.WebAudioSoundManager;
    const context = sound.context ?? null;

    this.sfx = createSfx(context, this.settings);
    this.music = startMusic(context, musicTracks.ruins, effectiveVolume(this.settings, 'music'));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.music?.stop();
      this.music = null;
      this.sfx?.stop();
      this.sfx = null;
    });

    this.createHeader();
    this.createRows();
    this.createFooter();
    this.bindKeys();
    this.render();
  }

  override update(): void {
    if (this.leaving) {
      return;
    }

    if (this.upKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.moveSelection(-1);
    }

    if (this.downKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.moveSelection(1);
    }

    if (this.leftKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.change(-1);
    }

    if (this.rightKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.change(1);
    }

    if (Phaser.Input.Keyboard.JustDown(this.muteKey)) {
      this.selected = 2;
      this.toggleMuteSetting();
    }

    if (this.exitKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.exit();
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
    const { layout, sizes } = settingsConfig;

    this.text(layout.titleX, layout.titleY, settingsConfig.title, sizes.title, palette.echo);
    this.text(
      layout.subtitleX,
      layout.subtitleY,
      settingsConfig.subtitle,
      sizes.subtitle,
      palette.muted,
    );

    const divider = this.add.graphics();

    divider.lineStyle(1, toColor(palette.line), 0.8);
    divider.lineBetween(layout.dividerLeft, layout.dividerY, layout.dividerRight, layout.dividerY);
  }

  private createRows(): void {
    const { layout } = settingsConfig;

    this.add
      .rectangle(
        layout.panelLeft,
        layout.panelTop,
        layout.panelWidth,
        layout.panelHeight,
        toColor(palette.panel),
        0.5,
      )
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.6);

    this.createVolumeRow(0, 0, 'music', settingsConfig.musicLabel);
    this.createVolumeRow(1, 1, 'sfx', settingsConfig.sfxLabel);
    this.createMuteRow();
    this.createToggleRow(3, 3, 'screenShake', settingsConfig.shakeLabel);
    this.createToggleRow(4, 4, 'damageNumbers', settingsConfig.damageNumbersLabel);
    this.createResetRow();
    this.createBackButton();
  }

  private createVolumeRow(index: number, row: number, channel: AudioChannel, label: string): void {
    const { layout, sizes } = settingsConfig;
    const top = layout.rowTops[row] ?? layout.rowTops[0];
    const centerY = top + layout.rowHeight / 2;
    const frame = this.add
      .rectangle(layout.rowLeft, top, layout.rowWidth, layout.rowHeight, toColor(palette.bg), 0.25)
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.8)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerdown', () => this.selectRow(index));

    this.selectionFrames.push(frame);

    this.text(layout.labelX, centerY, label, sizes.rowLabel, palette.text).setOrigin(0, 0.5);

    const percent = this.text(
      layout.percentX,
      centerY,
      formatVolume(0),
      sizes.rowValue,
      palette.muted,
    ).setOrigin(1, 0.5);

    this.createStepButton(index, layout.minusX, centerY, '−', () => this.change(-1));
    this.createStepButton(index, layout.plusX, centerY, '+', () => this.change(1));

    const segments: Phaser.GameObjects.Rectangle[] = [];

    for (let segment = 0; segment < 10; segment += 1) {
      const x = layout.segmentsX + segment * (layout.segmentWidth + layout.segmentGap);
      const bar = this.add
        .rectangle(
          x,
          centerY - layout.segmentHeight / 2,
          layout.segmentWidth,
          layout.segmentHeight,
          toColor(palette.line),
          0.25,
        )
        .setOrigin(0, 0);

      segments.push(bar);
    }

    this.volumeRows.push({ index, channel, segments, percent });
  }

  private createStepButton(
    rowIndex: number,
    x: number,
    centerY: number,
    label: string,
    action: () => void,
  ): void {
    const { layout, sizes } = settingsConfig;
    const button = this.add
      .rectangle(x, centerY, layout.buttonSize, layout.buttonSize, toColor(palette.panel), 1)
      .setStrokeStyle(1, toColor(palette.line), 0.9)
      .setInteractive({ useHandCursor: true });

    button.on('pointerover', () => button.setFillStyle(toColor(palette.echo), 0.18));
    button.on('pointerout', () => button.setFillStyle(toColor(palette.panel), 1));
    button.on('pointerdown', () => {
      this.selectRow(rowIndex);
      action();
    });

    this.text(x, centerY, label, sizes.button, palette.text).setOrigin(0.5);
  }

  private createMuteRow(): void {
    const { layout, sizes } = settingsConfig;
    const index = 2;
    const top = layout.rowTops[index] ?? layout.rowTops[0];
    const centerY = top + layout.rowHeight / 2;
    const frame = this.add
      .rectangle(layout.rowLeft, top, layout.rowWidth, layout.rowHeight, toColor(palette.bg), 0.25)
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.8)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerdown', () => {
      this.selectRow(index);
      this.toggleMuteSetting();
    });

    this.selectionFrames.push(frame);

    this.text(
      layout.labelX,
      centerY,
      settingsConfig.muteLabel,
      sizes.rowLabel,
      palette.text,
    ).setOrigin(0, 0.5);

    this.muteState = this.text(
      layout.muteValueX,
      centerY,
      settingsConfig.muteOn,
      sizes.rowValue,
      palette.heal,
    ).setOrigin(1, 0.5);
  }

  private createToggleRow(
    index: number,
    row: number,
    key: keyof EffectsSettings,
    label: string,
  ): void {
    const { layout, sizes } = settingsConfig;
    const top = layout.rowTops[row] ?? layout.rowTops[0];
    const centerY = top + layout.rowHeight / 2;
    const frame = this.add
      .rectangle(layout.rowLeft, top, layout.rowWidth, layout.rowHeight, toColor(palette.bg), 0.25)
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.8)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerdown', () => {
      this.selectRow(index);
      this.toggleEffectSetting(key);
    });

    this.selectionFrames.push(frame);

    this.text(layout.labelX, centerY, label, sizes.rowLabel, palette.text).setOrigin(0, 0.5);

    const state = this.text(
      layout.muteValueX,
      centerY,
      settingsConfig.toggleOn,
      sizes.rowValue,
      palette.heal,
    ).setOrigin(1, 0.5);

    this.toggleStates.push({ key, text: state });
  }

  /**
   * Destructive row: the first press only arms it, the second one resets.
   *
   * The confirmation expires after a few seconds, so a single accidental press
   * can never wipe the profile. The reset itself is a save-layer call; if the
   * storage refuses the write the screen says so and the profile stays intact.
   */
  private createResetRow(): void {
    const { layout, sizes } = settingsConfig;
    const index = 5;
    const top = layout.rowTops[index] ?? layout.rowTops[0];
    const centerY = top + layout.rowHeight / 2;
    const frame = this.add
      .rectangle(layout.rowLeft, top, layout.rowWidth, layout.rowHeight, toColor(palette.bg), 0.25)
      .setOrigin(0, 0)
      .setStrokeStyle(1, toColor(palette.line), 0.8)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerdown', () => {
      this.selectRow(index);
      this.requestReset();
    });

    this.selectionFrames.push(frame);

    this.text(
      layout.labelX,
      centerY,
      settingsConfig.resetLabel,
      sizes.rowLabel,
      palette.danger,
    ).setOrigin(0, 0.5);

    this.resetState = this.text(
      layout.muteValueX,
      centerY,
      settingsConfig.resetValue,
      sizes.rowValue,
      palette.muted,
    ).setOrigin(1, 0.5);
  }

  private createBackButton(): void {
    const { layout, sizes } = settingsConfig;
    const centerX = (layout.panelLeft + layout.panelWidth / 2) | 0;
    const frame = this.add
      .rectangle(
        centerX,
        layout.backY,
        layout.backWidth,
        layout.backHeight,
        toColor(palette.panel),
        1,
      )
      .setStrokeStyle(1, toColor(palette.line), 0.9)
      .setInteractive({ useHandCursor: true });

    frame.on('pointerover', () => frame.setFillStyle(toColor(palette.echo), 0.18));
    frame.on('pointerout', () => frame.setFillStyle(toColor(palette.panel), 1));
    frame.on('pointerdown', () => this.exit());

    this.selectionFrames.push(frame);

    this.text(
      centerX,
      layout.backY,
      `${settingsConfig.backLabel} [${settingsConfig.backHint}]`,
      sizes.back,
      palette.text,
    ).setOrigin(0.5);
  }

  private createFooter(): void {
    const { layout, sizes } = settingsConfig;
    const centerX = (layout.panelLeft + layout.panelWidth / 2) | 0;

    this.text(centerX, layout.hintY, settingsConfig.hint, sizes.hint, palette.muted).setOrigin(0.5);
    this.noteText = this.text(
      centerX,
      layout.noteY,
      settingsConfig.previewLabel,
      sizes.note,
      palette.muted,
    ).setOrigin(0.5);
    this.statusText = this.text(centerX, layout.statusY, '', sizes.status, palette.text).setOrigin(
      0.5,
    );
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (keyboard === null) {
      throw new Error('SettingsScene needs the keyboard input plugin');
    }

    const key = (code: number): Phaser.Input.Keyboard.Key => keyboard.addKey(code);

    this.upKeys = [key(Phaser.Input.Keyboard.KeyCodes.UP), key(Phaser.Input.Keyboard.KeyCodes.W)];
    this.downKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.DOWN),
      key(Phaser.Input.Keyboard.KeyCodes.S),
    ];
    this.leftKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.LEFT),
      key(Phaser.Input.Keyboard.KeyCodes.A),
    ];
    this.rightKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      key(Phaser.Input.Keyboard.KeyCodes.D),
    ];
    this.muteKey = key(Phaser.Input.Keyboard.KeyCodes.M);
    this.exitKeys = [
      key(Phaser.Input.Keyboard.KeyCodes.R),
      key(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  private moveSelection(delta: number): void {
    this.selected = (this.selected + delta + ROW_COUNT) % ROW_COUNT;
    this.render();
  }

  private selectRow(index: number): void {
    this.selected = index;
    this.render();
  }

  /** Adjust the selected row: a volume step or a toggle. */
  private change(direction: -1 | 1): void {
    if (this.selected === 0) {
      this.settings = adjustVolume(this.settings, 'music', direction);
      this.applySettings();
      this.persist();
      return;
    }

    if (this.selected === 1) {
      this.settings = adjustVolume(this.settings, 'sfx', direction);
      this.applySettings();
      this.persist();
      this.sfx?.play('pickup');
      return;
    }

    if (this.selected === 2) {
      this.toggleMuteSetting();
      return;
    }

    if (this.selected === 3) {
      this.toggleEffectSetting('screenShake');
      return;
    }

    if (this.selected === 4) {
      this.toggleEffectSetting('damageNumbers');
      return;
    }

    if (this.selected === 5) {
      this.requestReset();
    }
  }

  private toggleEffectSetting(key: keyof EffectsSettings): void {
    this.effects = toggleEffect(this.effects, key);
    this.persist();
    this.sfx?.play('uiClick');
    this.render();
  }

  private toggleMuteSetting(): void {
    this.settings = toggleMute(this.settings);
    this.applySettings();
    this.persist();

    if (!this.settings.muted) {
      this.sfx?.play('uiClick');
    }

    this.render();
  }

  private applySettings(): void {
    this.sfx?.setSettings(this.settings);
    this.music?.setVolume(effectiveVolume(this.settings, 'music'));
  }

  /**
   * Arm, then execute the profile reset.
   *
   * The first call only turns the row into "press again"; the second one writes
   * a fresh save over both slots and returns to the hub, which then reads the
   * empty profile. A failed write leaves the profile untouched.
   */
  private requestReset(): void {
    if (this.leaving) {
      return;
    }

    if (!this.resetArmed) {
      this.resetArmed = true;
      this.sfx?.play('uiClick');
      this.resetTimer?.remove(false);
      this.resetTimer = this.time.delayedCall(settingsConfig.resetConfirmSeconds * 1000, () => {
        this.resetArmed = false;
        this.resetTimer = null;
        this.render();
      });
      this.render();
      return;
    }

    this.resetArmed = false;
    this.resetTimer?.remove(false);
    this.resetTimer = null;
    this.sfx?.play('uiClick');

    if (!resetSave(this.storage)) {
      this.statusText.setText(settingsConfig.resetFailedLabel).setColor(palette.danger);
      this.render();
      return;
    }

    this.leaving = true;
    this.scene.start(SceneKey.Hub, {});
  }

  private persist(): void {
    const result = saveSettings(this.storage, this.save, this.settings, this.effects);

    this.save = result.save;
    this.settings = result.save.settings;
    this.effects = result.save.effects;
    this.statusText.setText(
      result.written ? settingsConfig.savedLabel : settingsConfig.saveFailedLabel,
    );
    this.statusText.setColor(result.written ? palette.muted : palette.danger);
  }

  private render(): void {
    const accentByChannel: Record<AudioChannel, string> = {
      music: palette.resonance,
      sfx: palette.echo,
    };
    const dim = this.settings.muted ? 0.35 : 1;

    for (const row of this.volumeRows) {
      const volume = row.channel === 'music' ? this.settings.musicVolume : this.settings.sfxVolume;
      const filled = volumeSegments(volume);

      row.segments.forEach((bar, index) => {
        bar.setFillStyle(
          toColor(index < filled ? accentByChannel[row.channel] : palette.line),
          index < filled ? 0.95 * dim : 0.25 * dim,
        );
      });

      row.percent
        .setText(formatVolume(volume))
        .setColor(this.settings.muted ? palette.muted : palette.text);
    }

    this.muteState.setText(this.settings.muted ? settingsConfig.muteOff : settingsConfig.muteOn);
    this.muteState.setColor(this.settings.muted ? palette.danger : palette.heal);

    for (const state of this.toggleStates) {
      const enabled = this.effects[state.key];

      state.text.setText(enabled ? settingsConfig.toggleOn : settingsConfig.toggleOff);
      state.text.setColor(enabled ? palette.heal : palette.muted);
    }

    this.resetState
      .setText(this.resetArmed ? settingsConfig.resetConfirm : settingsConfig.resetValue)
      .setColor(this.resetArmed ? palette.danger : palette.muted);

    this.selectionFrames.forEach((frame, index) => {
      const selected = index === this.selected;

      frame.setStrokeStyle(
        selected ? 3 : 1,
        selected ? toColor(palette.echo) : toColor(palette.line),
        selected ? 1 : 0.8,
      );
    });

    this.noteText.setText(
      this.settings.muted ? settingsConfig.mutedHint : settingsConfig.previewLabel,
    );
  }

  private exit(): void {
    if (this.leaving) {
      return;
    }

    this.leaving = true;
    this.scene.start(SceneKey.Hub, {});
  }
}
