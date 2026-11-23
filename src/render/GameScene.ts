import Phaser from 'phaser';
import { enemyDefinitions, enemyRing } from '../data/enemies';
import { gameUi } from '../data/game-ui';
import { shardDrop } from '../data/loot';
import { palette } from '../data/palette';
import { playerConfig } from '../data/player';
import { simConfig } from '../data/sim';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import type { Entity } from '../sim/entity';
import type { InputState } from '../sim/input';
import type { PlayerState } from '../sim/player';
import { createPlayer, isPlayerInvulnerable } from '../sim/player';
import { createRoom } from '../sim/room';
import { World } from '../sim/world';
import { isDebugEnabled } from '../ui/debug-flag';
import { DebugOverlay } from './DebugOverlay';
import { Hud } from './Hud';

const PROJECTILE_POOL_SIZE = 64;
const SHARD_POOL_SIZE = 256;

const colors = {
  echo: Phaser.Display.Color.HexStringToColor(palette.echo).color,
  text: Phaser.Display.Color.HexStringToColor(palette.text).color,
  line: Phaser.Display.Color.HexStringToColor(palette.line).color,
  shock: Phaser.Display.Color.HexStringToColor(palette.shock).color,
  steel: Phaser.Display.Color.HexStringToColor(palette.steel).color,
  shard: Phaser.Display.Color.HexStringToColor(palette.shard).color,
};

const DEATH_TITLE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.prompt}px`,
};

const DEATH_HINT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: uiFont.stack,
  fontSize: `${uiFont.sizes.subtitle}px`,
  color: palette.muted,
};

interface ControlKeys {
  up: Phaser.Input.Keyboard.Key[];
  down: Phaser.Input.Keyboard.Key[];
  left: Phaser.Input.Keyboard.Key[];
  right: Phaser.Input.Keyboard.Key[];
}

/**
 * Combat scene: owns the simulation world and turns it into pictures.
 *
 * The scene never moves entities itself. Every frame it converts the keyboard
 * into an `InputState`, feeds real elapsed time to `world.advance()` (which runs
 * whole fixed steps) and only mirrors the resulting positions into Phaser
 * objects. That keeps gameplay deterministic and free of Phaser imports in
 * `src/sim/`.
 */
export class GameScene extends Phaser.Scene {
  private world!: World;
  private player!: PlayerState;
  private playerRing!: Phaser.GameObjects.Arc;
  private playerCore!: Phaser.GameObjects.Arc;
  private enemyCircles: Phaser.GameObjects.Arc[] = [];
  private projectileCircles: Phaser.GameObjects.Arc[] = [];
  private shardCircles: Phaser.GameObjects.Arc[] = [];
  private hud!: Hud;
  private debugOverlay: DebugOverlay | null = null;
  private keys!: ControlKeys;
  private dashKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private pendingDash = false;
  private ended = false;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.world = new World({ seed: simConfig.defaultRunSeed });

    const player = createPlayer(this.world);

    if (player === null) {
      throw new Error('GameScene could not spawn the player');
    }

    this.player = player;
    this.pendingDash = false;
    this.ended = false;
    createRoom(this.world, 0);

    const camera = this.cameras.main;
    camera.setBackgroundColor(palette.bg);
    camera.setBounds(0, 0, this.world.arenaWidth, this.world.arenaHeight);

    this.drawArena();
    this.createEnemyPool();
    this.createProjectilePool();
    this.createShardPool();

    this.playerRing = this.add
      .circle(player.entity.x, player.entity.y, playerConfig.radius, colors.echo, 0.18)
      .setStrokeStyle(3, colors.echo)
      .setDepth(10);

    this.playerCore = this.add
      .circle(player.entity.x, player.entity.y, playerConfig.radius * 0.35, colors.text, 1)
      .setDepth(11);

    camera.startFollow(this.playerRing, true, 0.2, 0.2);

    this.bindKeys();
    this.hud = new Hud(this);
    this.debugOverlay = isDebugEnabled(window.location.search) ? new DebugOverlay(this) : null;
  }

  override update(time: number, delta: number): void {
    if (this.ended) {
      if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
        this.scene.restart();
      }

      return;
    }

    const steps = this.world.advance(delta / 1000, this.readInput());

    if (steps > 0) {
      this.pendingDash = false;
    }

    const { entity } = this.player;
    const ringColor = isPlayerInvulnerable(this.player) ? colors.shock : colors.echo;

    this.playerRing.setPosition(entity.x, entity.y).setStrokeStyle(3, ringColor);
    this.playerCore.setPosition(entity.x, entity.y);

    this.syncPool(this.enemyCircles, this.world.enemies);
    this.syncPool(this.projectileCircles, this.world.projectiles);
    this.syncPool(this.shardCircles, this.world.shards);
    this.hud.update(this.world);
    this.debugOverlay?.update(this.world, this.game.loop.actualFps, time);

    if (!this.player.alive) {
      this.showDeath();
    } else if (this.world.room?.status === 'won') {
      this.showVictory();
    }
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;

    if (!keyboard) {
      throw new Error('GameScene needs the keyboard input plugin');
    }

    const key = (code: number): Phaser.Input.Keyboard.Key => keyboard.addKey(code);

    this.keys = {
      up: [key(Phaser.Input.Keyboard.KeyCodes.W), key(Phaser.Input.Keyboard.KeyCodes.UP)],
      down: [key(Phaser.Input.Keyboard.KeyCodes.S), key(Phaser.Input.Keyboard.KeyCodes.DOWN)],
      left: [key(Phaser.Input.Keyboard.KeyCodes.A), key(Phaser.Input.Keyboard.KeyCodes.LEFT)],
      right: [key(Phaser.Input.Keyboard.KeyCodes.D), key(Phaser.Input.Keyboard.KeyCodes.RIGHT)],
    };
    this.dashKey = key(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.restartKey = key(Phaser.Input.Keyboard.KeyCodes.R);
  }

  private readInput(): InputState {
    const isDown = (list: Phaser.Input.Keyboard.Key[]): boolean => list.some((key) => key.isDown);

    if (Phaser.Input.Keyboard.JustDown(this.dashKey)) {
      this.pendingDash = true;
    }

    return {
      moveX: Number(isDown(this.keys.right)) - Number(isDown(this.keys.left)),
      moveY: Number(isDown(this.keys.down)) - Number(isDown(this.keys.up)),
      dash: this.pendingDash,
    };
  }

  private createEnemyPool(): void {
    this.enemyCircles = [];

    for (let i = 0; i < enemyRing.count; i += 1) {
      const circle = this.add
        .circle(0, 0, enemyDefinitions.crawler.radius, colors.steel, 0.9)
        .setDepth(5)
        .setVisible(false);

      this.enemyCircles.push(circle);
    }
  }

  private createProjectilePool(): void {
    this.projectileCircles = [];

    for (let i = 0; i < PROJECTILE_POOL_SIZE; i += 1) {
      const circle = this.add
        .circle(0, 0, weaponDefinitions.sparkWand.projectileRadius, colors.shock, 1)
        .setDepth(7)
        .setVisible(false);

      this.projectileCircles.push(circle);
    }
  }

  private createShardPool(): void {
    this.shardCircles = [];

    for (let i = 0; i < SHARD_POOL_SIZE; i += 1) {
      const circle = this.add
        .circle(0, 0, shardDrop.radius, colors.shard, 0.95)
        .setDepth(4)
        .setVisible(false);

      this.shardCircles.push(circle);
    }
  }

  private syncPool(
    circles: Phaser.GameObjects.Arc[],
    items: readonly { readonly entity: Entity }[],
  ): void {
    for (let i = 0; i < circles.length; i += 1) {
      const circle = circles[i];

      if (i >= items.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const item = items[i];

      if (!circle.visible) {
        circle.setVisible(true);
      }

      circle.setPosition(item.entity.x, item.entity.y);
    }
  }

  private drawArena(): void {
    const { arenaWidth, arenaHeight } = this.world;
    const graphics = this.add.graphics().setDepth(0);

    graphics.lineStyle(1, colors.line, 0.7);

    for (let x = 0; x <= arenaWidth; x += simConfig.gridCellSize) {
      graphics.lineBetween(x, 0, x, arenaHeight);
    }

    for (let y = 0; y <= arenaHeight; y += simConfig.gridCellSize) {
      graphics.lineBetween(0, y, arenaWidth, y);
    }

    graphics.lineStyle(2, colors.echo, 0.35);
    graphics.strokeRect(0, 0, arenaWidth, arenaHeight);
  }

  private showDeath(): void {
    this.finish(gameUi.deathTitle, gameUi.deathHint, palette.danger, true);
  }

  private showVictory(): void {
    this.finish(gameUi.victoryTitle, gameUi.victoryHint, palette.heal, false);
  }

  private finish(title: string, hint: string, color: string, hidePlayer: boolean): void {
    this.ended = true;

    this.cameras.main.stopFollow();

    if (hidePlayer) {
      this.playerRing.setVisible(false);
      this.playerCore.setVisible(false);
    }

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    this.add
      .text(centerX, centerY - 24, title, { ...DEATH_TITLE_STYLE, color })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100);

    this.add
      .text(centerX, centerY + 28, hint, DEATH_HINT_STYLE)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100);
  }
}
