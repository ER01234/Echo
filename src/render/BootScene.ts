import Phaser from 'phaser';
import { unlockAudio } from '../audio/audio-unlock';
import type { UnlockableAudio } from '../audio/audio-unlock';
import { bootScreen } from '../data/boot-screen';
import { palette } from '../data/palette';
import { SceneKey } from '../data/scenes';
import { uiFont } from '../data/typography';

const TITLE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.title}px`,
  color: palette.echo,
};

const PROMPT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.prompt}px`,
  color: palette.text,
};

/**
 * First scene: shows the title and waits for a user gesture.
 *
 * Browsers only allow Web Audio to start after a gesture, so the audio context
 * is resumed here before the first gameplay scene. If unlocking fails the game
 * still starts, just without sound.
 */
export class BootScene extends Phaser.Scene {
  private starting = false;

  constructor() {
    super({ key: SceneKey.Boot });
  }

  create(): void {
    const { width, height } = this.scale;

    this.cameras.main.setBackgroundColor(palette.bg);

    this.add
      .text(width / 2, height / 2 - 40, bootScreen.title, TITLE_STYLE)
      .setOrigin(0.5)
      .setLetterSpacing(18);

    const prompt = this.add
      .text(width / 2, height / 2 + 56, bootScreen.prompt, PROMPT_STYLE)
      .setOrigin(0.5);

    this.tweens.add({
      targets: prompt,
      alpha: { from: 1, to: bootScreen.pulseMinAlpha },
      duration: bootScreen.pulseDurationMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Either a click/tap or any key counts as the gesture that unlocks audio.
    this.input.once(Phaser.Input.Events.POINTER_DOWN, this.begin, this);
    this.input.keyboard?.once(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.begin, this);
  }

  private begin(): void {
    if (this.starting) {
      return;
    }

    this.starting = true;

    // Called synchronously inside the gesture handler, so the browser keeps
    // treating the context resume as user-initiated. The cast is needed because
    // Phaser's typings omit `unlocked` and not every sound manager has a context.
    unlockAudio(this.sound as UnlockableAudio)
      .then((result) => {
        if (result.status === 'running') {
          console.info(`[boot] audio is running (resumed: ${result.resumed})`);
        } else {
          console.warn(`[boot] audio is ${result.status}; continuing without sound`);
        }
      })
      .catch((error: unknown) => {
        console.warn('[boot] audio unlock failed; continuing without sound', error);
      });

    this.scene.start(SceneKey.Game);
  }
}
