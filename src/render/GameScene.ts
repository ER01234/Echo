import Phaser from 'phaser';
import { startMusic } from '../audio/music';
import type { MusicHandle } from '../audio/music';
import { createSfx } from '../audio/sfx';
import type { SfxHandle } from '../audio/sfx';
import { soundForWorldEvent } from '../audio/sfx-events';
import { abilityDefinitions } from '../data/abilities';
import { biomeDefinitions } from '../data/biomes';
import type { BiomeId } from '../data/biomes';
import {
  characterBaseStats,
  characterDefinitions,
  characterOrStarter,
  defaultCharacterId,
} from '../data/characters';
import type { CharacterId } from '../data/characters';
import { echoCombatConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import { enemyDefinitions, enemyRing } from '../data/enemies';
import type { EnemyId } from '../data/enemies';
import { gameUi } from '../data/game-ui';
import { hazardConfig } from '../data/hazards';
import { shardDrop } from '../data/loot';
import { mirrorConfig } from '../data/mirror';
import { mutationConfig } from '../data/mutations';
import { biomeMusicTrack, musicTracks } from '../data/music';
import { palette } from '../data/palette';
import { pauseConfig } from '../data/pause-ui';
import { playerConfig, playerLimits } from '../data/player';
import { SceneKey } from '../data/scenes';
import type { RunOutcome } from '../data/run-end';
import { normalizeSeed, seedConfig } from '../data/seed';
import type { EffectsSettings } from '../data/effect-settings';
import { effectiveVolume } from '../data/settings';
import type { AudioSettings } from '../data/settings';
import { statusDefinitions } from '../data/statuses';
import { tutorialHintById } from '../data/tutorial';
import type { TutorialHintId } from '../data/tutorial';
import { uiFont } from '../data/typography';
import { weaponDefinitions } from '../data/weapons';
import type { OrbitWeaponDefinition, WeaponDefinition, WeaponId } from '../data/weapons';
import { upgradeUi } from '../data/upgrade-ui';
import type { PortalDefinition } from '../data/portals';
import { resolveHubSelection } from '../meta/hub';
import { memoryEchoPower, memoryRank } from '../meta/memory';
import { recordBossDefeat } from '../meta/progress';
import { loadSave, writeSave } from '../meta/save';
import { resolveRunSeed } from '../meta/seed';
import { persistTutorialHint } from '../meta/tutorial';
import { metaRunBonuses } from '../meta/tree';
import type { MetaRunBonuses } from '../meta/tree';
import { createLocalStorageSaveStorage } from '../meta/storage';
import { botInput } from '../sim/bot';
import type { Entity } from '../sim/entity';
import { createRoomChoice, createMutationChoice, upgradeCard } from '../sim/choice';
import type { ChoiceCard } from '../sim/choice';
import type { EchoState } from '../sim/echo';
import { spawnEcho } from '../sim/echo';
import type { InputState } from '../sim/input';
import { spawnEnemyRing } from '../sim/enemy';
import type { PlayerState } from '../sim/player';
import { createPlayer, isPlayerInvulnerable, isPlayerShielded } from '../sim/player';
import { applyPortalReward, rollPortals } from '../sim/portal';
import { activateResonance } from '../sim/resonance';
import { createRoom } from '../sim/room';
import {
  biomeIdForRoom,
  biomeIndexForRoom,
  clampBossesDefeated,
  isRunComplete,
  roomIndexInBiome,
  runStructure,
} from '../sim/run';
import { StatBlock } from '../sim/stat-block';
import { dominantStatus } from '../sim/status';
import { installSynergies } from '../sim/synergy';
import { installMutationHooks, mutationCount } from '../sim/mutations';
import { TagCounter } from '../sim/tags';
import { applyUpgrade } from '../sim/upgrade';
import { equipWeapon, orbitBladePositions } from '../sim/weapon';
import { World } from '../sim/world';
import { isDebugEnabled } from '../ui/debug-flag';
import { isBotEnabled, parseSpeedFlag } from '../ui/dev-flags';
import { createTutorialState, updateTutorial } from '../ui/tutorial';
import type { TutorialSnapshot, TutorialState } from '../ui/tutorial';
import { drawArenaTiles } from './ArenaTiles';
import { BossHud } from './BossHud';
import { CombatEffects } from './CombatEffects';
import { DebugOverlay } from './DebugOverlay';
import {
  enemyRingTextureKey,
  enemyTextureKey,
  ensureEnemySilhouettes,
  silhouetteAlpha,
  silhouetteRing,
  silhouetteRotation,
  silhouetteScale,
} from './EnemySilhouettes';
import { Hud } from './Hud';
import { PauseMenu } from './PauseMenu';
import { PortalChoice } from './PortalChoice';
import { TutorialHint } from './TutorialHint';
import { UpgradeChoice } from './UpgradeChoice';

const PROJECTILE_POOL_SIZE = 64;
const ENEMY_PROJECTILE_POOL_SIZE = 64;
const SHARD_POOL_SIZE = 256;
const SUMMON_POOL_SIZE = 8;
const PUDDLE_POOL_SIZE = 32;
const HAZARD_POOL_SIZE = hazardConfig.maxActive;
const EFFECT_POOL_SIZE = 64;
const ORBIT_POOL_SIZE = 8;

const colors = {
  echo: Phaser.Display.Color.HexStringToColor(palette.echo).color,
  text: Phaser.Display.Color.HexStringToColor(palette.text).color,
  line: Phaser.Display.Color.HexStringToColor(palette.line).color,
  shock: Phaser.Display.Color.HexStringToColor(palette.shock).color,
  steel: Phaser.Display.Color.HexStringToColor(palette.steel).color,
  danger: Phaser.Display.Color.HexStringToColor(palette.danger).color,
  resonance: Phaser.Display.Color.HexStringToColor(palette.resonance).color,
  shard: Phaser.Display.Color.HexStringToColor(palette.shard).color,
};

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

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
 * Data carried into a restarted scene between rooms.
 *
 * The `StatBlock` is passed by reference instead of re-applying upgrade ids:
 * it already holds every modifier and keeps the restart logic tiny.
 */
interface GameSceneData {
  readonly stats?: StatBlock;
  readonly tags?: TagCounter;
  readonly weaponIds?: readonly WeaponId[];
  readonly upgradeIds?: readonly string[];
  readonly hp?: number;
  readonly shards?: number;
  readonly roomIndex?: number;
  /**
   * Dev override of the biome. A normal run derives it from `roomIndex`; the
   * override exists so a single biome can be inspected without a full run.
   */
  readonly biomeId?: BiomeId;
  /** Bosses defeated earlier in this run, carried between rooms and biomes. */
  readonly bossesDefeated?: number;
  /** Set by the elite portal; adds one extra elite to a wave room. */
  readonly eliteRoom?: boolean;
  /** Character chosen in the hub; the saved pick is the fallback. */
  readonly characterId?: CharacterId;
  /** Second Wind charges left; `undefined` starts from the meta tree. */
  readonly revivesLeft?: number;
  /**
   * Echo handed over by the hub. `null` means "no Echo"; `undefined` (a run
   * started without the hub) falls back to the saved hub selection.
   */
  readonly echo?: EchoSnapshot | null;
  /**
   * Bought meta-tree nodes. Passed by the hub so the run does not have to
   * re-read the save; `undefined` falls back to the stored list.
   */
  readonly metaNodes?: readonly string[];
  /** Bought "Deepen Memory" ranks; `undefined` reads the save. */
  readonly memoryRanks?: number;
  /** Run seed; `undefined` resolves the saved seed mode. */
  readonly seed?: number;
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
  private biomeId: BiomeId = 'ruins';
  private characterId: CharacterId = defaultCharacterId;
  private playerAccent = colors.echo;
  private bossesDefeated = 0;
  /** Progress earned by the boss of the current room, shown on the next screen. */
  private bossReward: { memoryGained: number; unlocked: readonly CharacterId[] } = {
    memoryGained: 0,
    unlocked: [],
  };
  private music: MusicHandle | null = null;
  private sfx: SfxHandle | null = null;
  private audioSettings!: AudioSettings;
  private effectsSettings!: EffectsSettings;
  private combatEffects!: CombatEffects;
  private runEcho: EchoSnapshot | null = null;
  private metaNodes: readonly string[] = [];
  private memoryRanks = 0;
  private runSeed: number = seedConfig.defaultSeed;
  private runBonuses: MetaRunBonuses = metaRunBonuses([]);
  private playerRing!: Phaser.GameObjects.Arc;
  private playerCore!: Phaser.GameObjects.Arc;
  private shieldRing!: Phaser.GameObjects.Arc;
  private slowAura!: Phaser.GameObjects.Arc;
  private echoGlow: Phaser.GameObjects.Arc | null = null;
  private echoRing: Phaser.GameObjects.Arc | null = null;
  private echoInner: Phaser.GameObjects.Arc | null = null;
  private echoCore: Phaser.GameObjects.Arc | null = null;
  private echoName: Phaser.GameObjects.Text | null = null;
  private echoOrbitBlades: Phaser.GameObjects.Arc[] = [];
  private mirrorGlow: Phaser.GameObjects.Arc | null = null;
  private mirrorRing: Phaser.GameObjects.Arc | null = null;
  private mirrorCore: Phaser.GameObjects.Arc | null = null;
  private mirrorName: Phaser.GameObjects.Text | null = null;
  private mirrorBlades: Phaser.GameObjects.Arc[] = [];
  private mirrorVisualId = 0;
  private enemySprites: Phaser.GameObjects.Image[] = [];
  private enemySpriteKeys: EnemyId[] = [];
  private bossRing: Phaser.GameObjects.Image | null = null;
  private bossRingKey: string | null = null;
  private statusRings: Phaser.GameObjects.Arc[] = [];
  private telegraphGraphics!: Phaser.GameObjects.Graphics;
  private projectileCircles: Phaser.GameObjects.Arc[] = [];
  private enemyProjectileCircles: Phaser.GameObjects.Arc[] = [];
  private shardCircles: Phaser.GameObjects.Arc[] = [];
  private summonCircles: Phaser.GameObjects.Arc[] = [];
  private puddleCircles: Phaser.GameObjects.Arc[] = [];
  private hazardCircles: Phaser.GameObjects.Arc[] = [];
  private effectRings: Phaser.GameObjects.Arc[] = [];
  private orbitBlades: Phaser.GameObjects.Arc[] = [];
  private auraCircles: Phaser.GameObjects.Arc[] = [];
  private hud!: Hud;
  private bossHud!: BossHud;
  private tutorialHint!: TutorialHint;
  private tutorialState: TutorialState = createTutorialState();
  private pauseMenu: PauseMenu | null = null;
  private debugOverlay: DebugOverlay | null = null;
  private keys!: ControlKeys;
  private dashKey!: Phaser.Input.Keyboard.Key;
  private abilityKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;
  private pauseKey!: Phaser.Input.Keyboard.Key;
  private pauseAltKey!: Phaser.Input.Keyboard.Key;
  private hubKey!: Phaser.Input.Keyboard.Key;
  private pendingDash = false;
  private pendingAbility = false;
  private rightWasDown = false;
  private phase: 'combat' | 'portal' | 'choice' | 'over' | 'paused' = 'combat';
  private choice: UpgradeChoice | null = null;
  private portalChoice: PortalChoice | null = null;
  /** `?bot=1`: the balance bot drives the player and picks every card. */
  private botEnabled = false;
  /** `?speed=N`: fixed-step multiplier for long automated runs. */
  private speedMultiplier = 1;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(data: GameSceneData = {}): void {
    const roomIndex = data.roomIndex ?? 0;

    this.runSeed = normalizeSeed(data.seed ?? this.savedRunSeed());
    this.world = new World({ seed: this.runSeed });
    this.biomeId = data.biomeId ?? biomeIdForRoom(roomIndex);
    this.characterId = characterOrStarter(data.characterId ?? this.savedCharacterId());
    this.playerAccent = toColor(palette[characterDefinitions[this.characterId].color]);
    this.bossesDefeated = clampBossesDefeated(data.bossesDefeated);
    this.runEcho = data.echo === undefined ? this.savedEcho() : data.echo;
    this.metaNodes = data.metaNodes ?? this.savedMetaNodes();
    this.memoryRanks = data.memoryRanks ?? this.savedMemoryRanks();
    this.runBonuses = metaRunBonuses(this.metaNodes);
    this.audioSettings = this.savedAudioSettings();
    this.effectsSettings = this.savedEffectsSettings();

    const stats = data.stats ?? this.startingStats();
    const weapons = data.weaponIds ?? this.startingWeapons();
    const tags =
      data.tags ?? new TagCounter(weapons.map((weaponId) => weaponDefinitions[weaponId].tag));
    const player = createPlayer(this.world, {
      stats,
      tags,
      weapons,
      upgrades: data.upgradeIds,
      abilityId: characterDefinitions[this.characterId].abilityId,
      revives: data.revivesLeft ?? this.runBonuses.revives,
    });

    if (player === null) {
      throw new Error('GameScene could not spawn the player');
    }

    this.player = player;
    this.pendingDash = false;
    this.pendingAbility = false;
    this.rightWasDown = false;
    this.bossReward = { memoryGained: 0, unlocked: [] };
    this.phase = 'combat';
    this.choice = null;
    this.portalChoice = null;
    this.echoGlow = null;
    this.echoRing = null;
    this.echoInner = null;
    this.echoCore = null;
    this.echoName = null;
    this.echoOrbitBlades = [];
    this.mirrorGlow = null;
    this.mirrorRing = null;
    this.mirrorCore = null;
    this.mirrorName = null;
    this.mirrorBlades = [];
    this.mirrorVisualId = 0;
    this.bossRing = null;
    this.bossRingKey = null;
    this.world.shardsCollected = data.shards ?? 0;
    createRoom(this.world, roomIndex, this.biomeId);

    if (data.eliteRoom && this.world.room?.kind === 'wave') {
      const eliteId = biomeDefinitions[this.biomeId].eliteIds[0];

      if (eliteId !== undefined) {
        spawnEnemyRing(this.world, eliteId, 1);
      }
    }

    installSynergies(this.world);
    installMutationHooks(this.world);

    if (data.hp !== undefined) {
      player.entity.hp = Math.min(player.entity.maxHp, Math.max(1, data.hp));
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.music?.stop();
      this.music = null;
      this.sfx?.stop();
      this.sfx = null;
      this.combatEffects.destroy();
      this.tutorialHint.destroy();
      this.pauseMenu?.destroy();
      this.pauseMenu = null;
      this.choice?.destroy();
      this.choice = null;
      this.portalChoice?.destroy();
      this.portalChoice = null;
    });

    const camera = this.cameras.main;
    camera.setBackgroundColor(toColor(palette[biomeDefinitions[this.biomeId].arena.floor]));
    camera.setBounds(0, 0, this.world.arenaWidth, this.world.arenaHeight);

    drawArenaTiles(this, this.world, biomeDefinitions[this.biomeId]);
    ensureEnemySilhouettes(this);
    this.createEnemyPool();
    this.createStatusPool();
    this.telegraphGraphics = this.add.graphics().setDepth(6);
    this.createProjectilePool();
    this.createEnemyProjectilePool();
    this.createShardPool();
    this.createSummonPool();
    this.createPuddlePool();
    this.createHazardPool();
    this.createEffectPool();
    this.createOrbitPool();
    this.createAuraPool();
    this.combatEffects = new CombatEffects(this, this.cameras.main, this.effectsSettings);

    this.playerRing = this.add
      .circle(player.entity.x, player.entity.y, playerConfig.radius, this.playerAccent, 0.18)
      .setStrokeStyle(3, this.playerAccent)
      .setDepth(10);

    this.playerCore = this.add
      .circle(player.entity.x, player.entity.y, playerConfig.radius * 0.35, colors.text, 1)
      .setDepth(11);

    this.shieldRing = this.add
      .circle(player.entity.x, player.entity.y, playerConfig.radius + 8, 0, 0)
      .setStrokeStyle(3, toColor(palette.heal), 0.6)
      .setDepth(12)
      .setVisible(false);

    this.slowAura = this.add
      .circle(player.entity.x, player.entity.y, 230, 0, 0)
      .setStrokeStyle(2, toColor(palette.echo), 0.25)
      .setDepth(2)
      .setVisible(false);

    this.createRunEcho();

    camera.startFollow(this.playerRing, true, 0.2, 0.2);

    this.bindKeys();
    this.hud = new Hud(this);
    this.bossHud = new BossHud(this);
    this.tutorialState = createTutorialState(this.savedTutorialSeen());
    this.tutorialHint = new TutorialHint(this);
    this.pauseMenu = new PauseMenu(this, {
      resume: () => this.resumePause(),
      restart: () => this.restartRun(),
      hub: () => this.exitToHub(),
    });
    this.startMusic();
    this.startSfx();

    // Dev-only switches: the production build ignores them, like the debug
    // handle in `main.ts`. Without a flag the run behaves normally.
    const search = import.meta.env.DEV ? window.location.search : '';

    this.botEnabled = isBotEnabled(search);
    this.speedMultiplier = parseSpeedFlag(search);
    this.debugOverlay = isDebugEnabled(search) ? new DebugOverlay(this) : null;
  }

  /**
   * Start the procedural theme of the room.
   *
   * Boss arenas get their own track; wave rooms use the biome's. A missing or
   * still-suspended AudioContext means silence, never an error: the boot screen
   * resumes the context on the first gesture, and a browser that blocks audio
   * must not break the game.
   */
  private startMusic(): void {
    const sound = this.sound as Phaser.Sound.WebAudioSoundManager;
    const context = sound.context ?? null;
    const trackId = this.world.room?.kind === 'boss' ? 'boss' : biomeMusicTrack(this.biomeId);

    this.music?.stop();
    this.music = startMusic(
      context,
      musicTracks[trackId],
      effectiveVolume(this.audioSettings, 'music'),
    );
  }

  /**
   * Create the effect mixer for this room.
   *
   * The recipes are generated lazily on the first play, so entering a room does
   * not synthesise every sound. A missing AudioContext leaves the game silent.
   */
  private startSfx(): void {
    const sound = this.sound as Phaser.Sound.WebAudioSoundManager;

    this.sfx?.stop();
    this.sfx = createSfx(sound.context ?? null, this.audioSettings);
  }

  /**
   * Turn simulation events into every piece of feedback.
   *
   * `World.events` is drained every frame, including the frames where the room
   * is already won or lost, so a death rattle cannot get stuck in the queue.
   * One branch plays the sound, another feeds the pooled sparks, damage numbers
   * and camera shake; nothing here writes to the simulation.
   */
  private handleWorldEvents(time: number): void {
    this.combatEffects.beginFrame();

    for (const event of this.world.takeEvents()) {
      this.sfx?.play(soundForWorldEvent(event));
      this.combatEffects.handleEvent(event, time);
    }
  }

  /**
   * Feed the tutorial scheduler and draw whichever hint it returns.
   *
   * The snapshot comes from the simulation, so the hints follow the real fight
   * instead of a timer: the controls hint disappears once the player actually
   * dashes, and the danger hint waits for the first hostile wind-up.
   */
  private updateTutorial(deltaMs: number): void {
    const snapshot: TutorialSnapshot = {
      elapsed: this.world.time,
      dashing: this.player.dashTimeLeft > 0,
      telegraph: this.hasHostileTelegraph(),
      hasEcho: this.world.echo !== null,
    };
    const { id, started } = updateTutorial(this.tutorialState, snapshot, deltaMs / 1000);

    if (started !== null) {
      this.rememberTutorialHint(started);
    }

    if (id === null) {
      this.tutorialHint.hide();
    } else {
      this.tutorialHint.show(tutorialHintById[id].text);
    }

    this.tutorialHint.update(deltaMs / 1000);
  }

  /** True while an enemy or the boss is winding up an attack. */
  private hasHostileTelegraph(): boolean {
    const boss = this.world.boss;

    if (boss !== null && boss.enemy.entity.active && boss.action !== null && boss.windupFor > 0) {
      return true;
    }

    for (const enemy of this.world.enemies) {
      if (enemy.phase === 'windup' && enemy.definition.attack !== undefined) {
        return true;
      }
    }

    return false;
  }

  /**
   * Freeze the run and show the pause panel.
   *
   * The simulation only moves inside `update`, so not calling `world.advance`
   * stops enemies, bullets and timers while the world, camera and HUD stay
   * exactly as they were. Music drops to a quiet level so that the pause is
   * audible, and the tutorial line is cleared before the panel appears.
   */
  private openPause(): void {
    if (this.phase !== 'combat' || this.pauseMenu === null) {
      return;
    }

    this.phase = 'paused';
    this.tutorialHint.clear();
    this.music?.setVolume(effectiveVolume(this.audioSettings, 'music') * pauseConfig.musicDuck);
    this.pauseMenu.show(this.pauseSummary());
  }

  /** Close the panel and let the simulation run again. */
  private resumePause(): void {
    if (this.phase !== 'paused') {
      return;
    }

    this.phase = 'combat';
    this.pauseMenu?.hide();
    this.music?.setVolume(effectiveVolume(this.audioSettings, 'music'));
    this.pendingDash = false;
    this.pendingAbility = false;
  }

  /** Keys of the open pause panel; the simulation stays frozen here. */
  private updatePause(): void {
    if (
      Phaser.Input.Keyboard.JustDown(this.pauseKey) ||
      Phaser.Input.Keyboard.JustDown(this.pauseAltKey)
    ) {
      this.resumePause();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
      this.restartRun();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.hubKey)) {
      this.exitToHub();
    }
  }

  /** Abandon the run and start a fresh one with the same hub pick. */
  private restartRun(): void {
    this.scene.restart({});
  }

  /** Leave the run for the hub; the run is lost, as on the Staging Ground. */
  private exitToHub(): void {
    this.scene.start(SceneKey.Hub, {});
  }

  /** "КОМНАТА 3 ИЗ 12 · HP 70/100 · ОСКОЛКИ 24". */
  private pauseSummary(): string {
    const room = this.world.room;

    return replaceTokens(pauseConfig.summaryTemplate, {
      room: String((room?.roomIndex ?? 0) + 1),
      total: String(runStructure.totalRooms),
      hp: String(Math.max(0, Math.ceil(this.player.entity.hp))),
      maxHp: String(Math.max(1, Math.ceil(this.player.entity.maxHp))),
      shards: String(this.world.shardsCollected),
    });
  }

  override update(time: number, delta: number): void {
    this.handleWorldEvents(time);

    if (this.phase === 'paused') {
      this.updatePause();
      return;
    }

    this.combatEffects.update(delta);

    if (this.phase !== 'combat') {
      this.tutorialHint.clear();

      if (this.phase === 'over' && Phaser.Input.Keyboard.JustDown(this.restartKey)) {
        this.scene.restart({});
      }

      return;
    }

    if (
      Phaser.Input.Keyboard.JustDown(this.pauseKey) ||
      Phaser.Input.Keyboard.JustDown(this.pauseAltKey)
    ) {
      this.openPause();
      return;
    }

    const input = this.botEnabled ? botInput(this.world) : this.readInput();
    const steps = this.world.advance((delta / 1000) * this.speedMultiplier, input);

    if (steps > 0) {
      this.pendingDash = false;
      this.pendingAbility = false;
    }

    this.updateTutorial(delta);

    const { entity } = this.player;
    const ringColor = isPlayerInvulnerable(this.player) ? colors.shock : this.playerAccent;

    this.playerRing.setPosition(entity.x, entity.y).setStrokeStyle(3, ringColor);
    this.playerCore.setPosition(entity.x, entity.y);

    const ability = abilityDefinitions[this.player.abilityId];
    const shielded = isPlayerShielded(this.player);

    this.shieldRing.setPosition(entity.x, entity.y).setVisible(shielded);

    if (shielded) {
      const maxShield = ability.kind === 'bastion' ? Math.max(1, ability.shield) : 1;
      const strength = Math.min(1, this.player.shieldHp / maxShield);

      this.shieldRing.setStrokeStyle(3, toColor(palette[ability.color]), 0.3 + strength * 0.45);
    }

    const slowLeft = this.world.enemySlowRemaining;

    this.slowAura.setPosition(entity.x, entity.y).setVisible(slowLeft > 0);

    if (slowLeft > 0) {
      this.slowAura.setAlpha(Math.min(0.4, slowLeft * 0.12));
    }

    this.syncEnemies();
    this.syncBossRing(time);
    this.syncStatuses();
    this.syncTelegraphs();
    this.syncPuddles();
    this.syncHazards();
    this.syncSummons();
    this.syncOrbits();
    this.syncAuras();
    this.syncEcho();
    this.syncMirror();
    this.syncProjectiles();
    this.syncEnemyProjectiles();
    this.syncPool(this.shardCircles, this.world.shards);
    this.syncEffects();
    this.hud.update(this.world);
    this.bossHud.update(this.world);
    this.debugOverlay?.update(this.world, this.game.loop.actualFps, time);

    if (!this.player.alive) {
      this.endRun('death');
    } else if (this.world.room?.status === 'won') {
      if (this.world.room.kind === 'boss') {
        this.showBossVictory();
      } else {
        this.showPortals();
      }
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
    this.abilityKey = key(Phaser.Input.Keyboard.KeyCodes.Q);
    this.restartKey = key(Phaser.Input.Keyboard.KeyCodes.R);
    this.pauseKey = key(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.pauseAltKey = key(Phaser.Input.Keyboard.KeyCodes.P);
    this.hubKey = key(Phaser.Input.Keyboard.KeyCodes.H);
    // Right mouse is the second ability binding from docs/02; without this the
    // browser menu would open on every cast.
    this.input.mouse?.disableContextMenu();
  }

  private readInput(): InputState {
    const isDown = (list: Phaser.Input.Keyboard.Key[]): boolean => list.some((key) => key.isDown);

    if (Phaser.Input.Keyboard.JustDown(this.dashKey)) {
      this.pendingDash = true;
    }

    if (Phaser.Input.Keyboard.JustDown(this.abilityKey)) {
      this.pendingAbility = true;
    }

    const rightDown = this.input.activePointer.rightButtonDown();

    if (rightDown && !this.rightWasDown) {
      this.pendingAbility = true;
    }

    this.rightWasDown = rightDown;

    return {
      moveX: Number(isDown(this.keys.right)) - Number(isDown(this.keys.left)),
      moveY: Number(isDown(this.keys.down)) - Number(isDown(this.keys.up)),
      dash: this.pendingDash,
      ability: this.pendingAbility,
    };
  }

  private createEnemyPool(): void {
    this.enemySprites = [];
    this.enemySpriteKeys = [];

    for (let i = 0; i < enemyRing.count; i += 1) {
      const sprite = this.add.image(0, 0, enemyTextureKey('crawler')).setDepth(5).setVisible(false);

      this.enemySprites.push(sprite);
      this.enemySpriteKeys.push('crawler');
    }
  }

  /**
   * Mirror every enemy with its silhouette.
   *
   * The texture is swapped only when the slot changes type, which keeps 150
   * draws cheap; rotation is data-driven, so only directional silhouettes turn.
   */
  private syncEnemies(): void {
    for (let i = 0; i < this.enemySprites.length; i += 1) {
      const sprite = this.enemySprites[i];

      if (i >= this.world.enemies.length) {
        if (sprite.visible) {
          sprite.setVisible(false);
        }

        continue;
      }

      const enemy = this.world.enemies[i];
      const kind = enemy.kind;

      if (this.enemySpriteKeys[i] !== kind) {
        sprite.setTexture(enemyTextureKey(kind));
        this.enemySpriteKeys[i] = kind;
      }

      sprite
        .setPosition(enemy.entity.x, enemy.entity.y)
        .setScale(silhouetteScale(kind, enemy.entity.radius))
        .setRotation(silhouetteRotation(kind, enemy.facing))
        .setAlpha(silhouetteAlpha(kind, enemy.phase))
        .setVisible(true);
    }
  }

  /** Slow decorative ring behind a boss, baked from the same silhouette data. */
  private syncBossRing(time: number): void {
    const boss = this.world.boss;
    const ring = boss === null ? null : silhouetteRing(boss.enemy.kind);

    if (boss === null || ring === null) {
      this.bossRing?.setVisible(false);
      return;
    }

    const kind = boss.enemy.kind;
    const key = enemyRingTextureKey(kind);

    if (this.bossRing === null || this.bossRingKey !== key) {
      this.bossRing?.destroy();
      this.bossRing = this.add.image(0, 0, key).setDepth(4).setAlpha(0.55);
      this.bossRingKey = key;
    }

    this.bossRing
      .setPosition(boss.enemy.entity.x, boss.enemy.entity.y)
      .setScale(silhouetteScale(kind, boss.enemy.entity.radius))
      .setRotation((time / 1000) * 0.45)
      .setVisible(true);
  }

  /** One transparent ring per enemy slot, tinted by its dominant status. */
  private createStatusPool(): void {
    this.statusRings = [];

    for (let i = 0; i < enemyRing.count; i += 1) {
      const ring = this.add
        .circle(0, 0, enemyDefinitions.crawler.radius + 4, 0, 0)
        .setStrokeStyle(2, colors.shock)
        .setDepth(6)
        .setVisible(false);

      this.statusRings.push(ring);
    }
  }

  private syncStatuses(): void {
    for (let i = 0; i < this.statusRings.length; i += 1) {
      const ring = this.statusRings[i];

      if (i >= this.world.enemies.length) {
        if (ring.visible) {
          ring.setVisible(false);
        }

        continue;
      }

      const enemy = this.world.enemies[i];
      const status = dominantStatus(enemy.statuses);

      if (status === null) {
        if (ring.visible) {
          ring.setVisible(false);
        }

        continue;
      }

      const color = Phaser.Display.Color.HexStringToColor(
        palette[statusDefinitions[status].color],
      ).color;

      ring
        .setPosition(enemy.entity.x, enemy.entity.y)
        .setRadius(enemy.entity.radius + 4)
        .setStrokeStyle(2, color)
        .setVisible(true);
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

  /**
   * Draw every active wind-up as a danger-coloured warning.
   *
   * The graphic is rebuilt from scratch each frame: it is the only reliable way
   * to show a circle that changes radius and a line whose alpha grows as the
   * attack becomes imminent. Only a handful of enemies are ever winding up.
   */
  private syncTelegraphs(): void {
    const graphics = this.telegraphGraphics;

    graphics.clear();

    const boss = this.world.boss;

    if (boss !== null && boss.enemy.entity.active && boss.action !== null && boss.windupFor > 0) {
      const phase = boss.definition.phases[boss.phase - 1];
      const progress = Math.min(
        1,
        Math.max(0, 1 - boss.windupFor / Math.max(boss.windupTotal, 0.0001)),
      );
      const alpha = 0.35 + progress * 0.55;
      const x = boss.enemy.entity.x;
      const y = boss.enemy.entity.y;

      graphics.lineStyle(3, colors.danger, alpha);

      if (boss.action === 'slam') {
        graphics.strokeCircle(x, y, phase.slam.radius);
        graphics.fillStyle(colors.danger, 0.08 + progress * 0.12);
        graphics.fillCircle(x, y, phase.slam.radius);
      } else if (boss.action === 'volley') {
        graphics.strokeCircle(x, y, 90 + progress * 35);
        graphics.strokeCircle(x, y, 55 + progress * 25);

        for (let index = 0; index < 8; index += 1) {
          const angle = (Math.PI * 2 * index) / 8;

          graphics.lineBetween(
            x + Math.cos(angle) * 35,
            y + Math.sin(angle) * 35,
            x + Math.cos(angle) * (95 + progress * 35),
            y + Math.sin(angle) * (95 + progress * 35),
          );
        }
      } else {
        graphics.strokeCircle(x, y, 100 + progress * 25);
        graphics.fillStyle(colors.resonance, 0.06 + progress * 0.1);
        graphics.fillCircle(x, y, 100 + progress * 25);
      }
    }

    for (const enemy of this.world.enemies) {
      const attack = enemy.definition.attack;

      if (enemy.phase !== 'windup' || attack === undefined) {
        continue;
      }

      const progress = Math.min(
        1,
        Math.max(0, 1 - enemy.phaseFor / Math.max(enemy.windupTotal, 0.0001)),
      );
      const alpha = 0.35 + progress * 0.55;
      const x = enemy.entity.x;
      const y = enemy.entity.y;

      graphics.lineStyle(2, colors.danger, alpha);

      switch (attack.kind) {
        case 'projectile':
          graphics.lineBetween(x, y, enemy.targetX, enemy.targetY);
          graphics.fillStyle(colors.danger, alpha);
          graphics.fillCircle(enemy.targetX, enemy.targetY, 5);
          break;
        case 'charge':
          graphics.lineBetween(x, y, enemy.targetX, enemy.targetY);
          break;
        case 'explode':
        case 'slam':
          graphics.strokeCircle(x, y, attack.radius);
          graphics.fillStyle(colors.danger, 0.08 + progress * 0.12);
          graphics.fillCircle(x, y, attack.radius);
          break;
        case 'blink':
          graphics.strokeCircle(enemy.targetX, enemy.targetY, enemy.entity.radius + 8);
          graphics.lineBetween(x, y, enemy.targetX, enemy.targetY);
          break;
        case 'hatch': {
          // A growing ring around the egg reads as "something is waking up".
          const radius = enemy.entity.radius + 6 + progress * 18;

          graphics.strokeCircle(x, y, radius);
          graphics.fillStyle(colors.danger, 0.05 + progress * 0.1);
          graphics.fillCircle(x, y, radius);
          break;
        }
      }
    }
  }

  private createEnemyProjectilePool(): void {
    this.enemyProjectileCircles = [];

    for (let i = 0; i < ENEMY_PROJECTILE_POOL_SIZE; i += 1) {
      const circle = this.add.circle(0, 0, 1, colors.danger, 1).setDepth(7).setVisible(false);

      this.enemyProjectileCircles.push(circle);
    }
  }

  private syncEnemyProjectiles(): void {
    const projectiles = this.world.enemyProjectiles;

    for (let i = 0; i < this.enemyProjectileCircles.length; i += 1) {
      const circle = this.enemyProjectileCircles[i];

      if (i >= projectiles.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const projectile = projectiles[i];

      circle
        .setPosition(projectile.entity.x, projectile.entity.y)
        .setRadius(projectile.entity.radius)
        .setFillStyle(toColor(palette[projectile.color]), 1)
        .setVisible(true);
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

  private createSummonPool(): void {
    this.summonCircles = [];

    for (let i = 0; i < SUMMON_POOL_SIZE; i += 1) {
      const circle = this.add.circle(0, 0, 8, colors.echo, 0.9).setDepth(8).setVisible(false);

      this.summonCircles.push(circle);
    }
  }

  private createPuddlePool(): void {
    this.puddleCircles = [];

    for (let i = 0; i < PUDDLE_POOL_SIZE; i += 1) {
      const circle = this.add
        .circle(0, 0, 1, toColor(palette.poison), 0.22)
        .setDepth(3)
        .setVisible(false);

      this.puddleCircles.push(circle);
    }
  }

  private createHazardPool(): void {
    this.hazardCircles = [];

    for (let i = 0; i < HAZARD_POOL_SIZE; i += 1) {
      const circle = this.add
        .circle(0, 0, 1, toColor(palette.poison), 0.22)
        .setStrokeStyle(2, toColor(palette.poison), 0.55)
        .setDepth(3)
        .setVisible(false);

      this.hazardCircles.push(circle);
    }
  }

  /** Mirror toxic pools; the alpha breathes so a hazard never hides under loot. */
  private syncHazards(): void {
    const hazards = this.world.hazards;

    for (let i = 0; i < this.hazardCircles.length; i += 1) {
      const circle = this.hazardCircles[i];

      if (i >= hazards.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const hazard = hazards[i];
      // Brighten as the next damage tick approaches, so the pool warns instead
      // of hiding under loot.
      const tickProgress = 1 - hazard.tickTimer / Math.max(hazard.tickInterval, 0.0001);
      const alpha = 0.2 + tickProgress * 0.16;

      circle
        .setPosition(hazard.x, hazard.y)
        .setRadius(hazard.radius)
        .setFillStyle(toColor(palette[hazard.color]), alpha)
        .setStrokeStyle(3, toColor(palette[hazard.color]), 0.85)
        .setVisible(true);
    }
  }

  private createEffectPool(): void {
    this.effectRings = [];

    for (let i = 0; i < EFFECT_POOL_SIZE; i += 1) {
      const ring = this.add
        .circle(0, 0, 1, 0, 0)
        .setStrokeStyle(3, colors.shock)
        .setDepth(9)
        .setVisible(false);

      this.effectRings.push(ring);
    }
  }

  private createOrbitPool(): void {
    this.orbitBlades = [];

    for (let i = 0; i < ORBIT_POOL_SIZE; i += 1) {
      const circle = this.add.circle(0, 0, 10, colors.echo, 0.85).setDepth(8).setVisible(false);

      this.orbitBlades.push(circle);
    }
  }

  private createAuraPool(): void {
    this.auraCircles = [];

    for (let i = 0; i < ORBIT_POOL_SIZE; i += 1) {
      const circle = this.add
        .circle(0, 0, 1, toColor(palette.poison), 0.06)
        .setStrokeStyle(2, toColor(palette.poison), 0.3)
        .setDepth(3)
        .setVisible(false);

      this.auraCircles.push(circle);
    }
  }

  /** Draw one translucent ring per equipped aura weapon. */
  private syncAuras(): void {
    let slot = 0;

    for (const weapon of this.player.weapons) {
      const definition: WeaponDefinition = weaponDefinitions[weapon.id];

      if (definition.kind !== 'aura' || slot >= this.auraCircles.length) {
        continue;
      }

      const circle = this.auraCircles[slot];
      const color = toColor(palette[definition.color]);

      circle
        .setPosition(this.player.entity.x, this.player.entity.y)
        .setRadius(definition.aura.radius)
        .setFillStyle(color, 0.05)
        .setStrokeStyle(2, color, 0.3)
        .setVisible(true);
      slot += 1;
    }

    for (; slot < this.auraCircles.length; slot += 1) {
      this.auraCircles[slot].setVisible(false);
    }
  }

  private syncProjectiles(): void {
    const projectiles = this.world.projectiles;

    for (let i = 0; i < this.projectileCircles.length; i += 1) {
      const circle = this.projectileCircles[i];

      if (i >= projectiles.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const projectile = projectiles[i];

      circle
        .setPosition(projectile.entity.x, projectile.entity.y)
        .setRadius(projectile.entity.radius)
        .setFillStyle(toColor(palette[projectile.color]), 1)
        .setVisible(true);
    }
  }

  private syncPuddles(): void {
    const puddles = this.world.puddles;

    for (let i = 0; i < this.puddleCircles.length; i += 1) {
      const circle = this.puddleCircles[i];

      if (i >= puddles.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const puddle = puddles[i];
      const color = palette[statusDefinitions[puddle.status].color];

      circle
        .setPosition(puddle.x, puddle.y)
        .setRadius(puddle.radius)
        .setFillStyle(toColor(color), 0.22)
        .setVisible(true);
    }
  }

  private syncEffects(): void {
    const effects = this.world.effects;

    for (let i = 0; i < this.effectRings.length; i += 1) {
      const ring = this.effectRings[i];

      if (i >= effects.length) {
        if (ring.visible) {
          ring.setVisible(false);
        }

        continue;
      }

      const effect = effects[i];
      const progress = 1 - effect.remaining / effect.duration;
      const radius = effect.radius * (0.35 + progress * 0.65);
      const alpha = Math.max(0, effect.remaining / effect.duration);

      ring
        .setPosition(effect.x, effect.y)
        .setRadius(radius)
        .setStrokeStyle(3, toColor(palette[effect.color]), alpha)
        .setVisible(true);
    }
  }

  private syncOrbits(): void {
    let slot = 0;

    for (const weapon of this.player.weapons) {
      const definition: WeaponDefinition = weaponDefinitions[weapon.id];

      if (definition.kind !== 'orbit') {
        continue;
      }

      for (const blade of orbitBladePositions(
        this.player.entity.x,
        this.player.entity.y,
        definition.orbit.radius,
        definition.orbit.count,
        weapon.angle,
      )) {
        if (slot >= this.orbitBlades.length) {
          break;
        }

        this.orbitBlades[slot]
          .setPosition(blade.x, blade.y)
          .setRadius(definition.orbit.bladeRadius)
          .setFillStyle(toColor(palette[definition.color]), 0.85)
          .setVisible(true);
        slot += 1;
      }
    }

    for (; slot < this.orbitBlades.length; slot += 1) {
      this.orbitBlades[slot].setVisible(false);
    }
  }

  /**
   * Read the hub choice from the save.
   *
   * Only used when the scene is started directly (a dev console start, or a
   * fallback path): a normal run receives the Echo through the scene data, so
   * the hub and the run cannot disagree about which ghost is present.
   */
  private savedEcho(): EchoSnapshot | null {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return resolveHubSelection(save).echo;
  }

  /** Character the hub picked; used when the scene is started directly. */
  private savedCharacterId(): CharacterId {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return resolveHubSelection(save).characterId;
  }

  /** Same fallback for the meta tree when the scene is started directly. */
  private savedMetaNodes(): readonly string[] {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return save.meta.purchasedNodes;
  }

  /** Bought Memory ranks; also used when the scene is started directly. */
  private savedMemoryRanks(): number {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return memoryRank(save);
  }

  /** Run seed from the saved mode; used when the scene is started directly. */
  private savedRunSeed(): number {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return resolveRunSeed(save.hub, new Date()).seed;
  }

  /** Volume and mute chosen on the settings screen; defaults when unavailable. */
  private savedAudioSettings(): AudioSettings {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return save.settings;
  }

  /** Screen shake and damage-number switches, read once per room. */
  private savedEffectsSettings(): EffectsSettings {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return save.effects;
  }

  /** Tutorial hints this profile has already seen; a fresh save starts empty. */
  private savedTutorialSeen(): readonly TutorialHintId[] {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    return save.tutorial.seen;
  }

  /**
   * Persist one shown hint.
   *
   * A failed write is ignored on purpose: the hint already appeared, and losing
   * the "seen" flag only means it may show once more in a later room.
   */
  private rememberTutorialHint(id: TutorialHintId): void {
    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);

    persistTutorialHint(storage, save, id);
  }

  /** Starting stats of the chosen character with the bought meta nodes applied. */
  private startingStats(): StatBlock {
    const stats = new StatBlock(characterBaseStats(this.characterId));

    stats.addModifiers(this.runBonuses.playerModifiers);

    return stats;
  }

  /** Starting weapons: the character's own plus whatever the tree unlocked. */
  private startingWeapons(): readonly WeaponId[] {
    const weapons: WeaponId[] = [characterDefinitions[this.characterId].startingWeaponId];

    for (const id of this.runBonuses.startingWeapons) {
      if (weapons.length >= playerLimits.maxWeapons) {
        break;
      }

      if (!weapons.includes(id)) {
        weapons.push(id);
      }
    }

    return weapons;
  }

  /**
   * Bring the Echo chosen in the hub into the run.
   *
   * The snapshot travels through the scene data (`echo`), so every room of the
   * run gets the same ghost even if the save changes after the run started.
   */
  private createRunEcho(): void {
    const snapshot = this.runEcho;

    if (snapshot === null) {
      return;
    }

    const echo = spawnEcho(this.world, snapshot, {
      powerBonus: this.runBonuses.echoPower + memoryEchoPower(this.memoryRanks),
      statModifiers: this.runBonuses.echoModifiers,
    });

    if (echo === null) {
      return;
    }

    this.world.resonance = activateResonance(this.player.tags.snapshot(), snapshot.tags);

    const { x, y } = echo.entity;

    this.echoGlow = this.add.circle(x, y, 30, colors.echo, 0.09).setDepth(8);
    this.echoRing = this.add
      .circle(x, y, 20, colors.echo, 0.05)
      .setStrokeStyle(2, colors.echo, 0.55)
      .setDepth(9);
    this.echoInner = this.add
      .circle(x, y, 12, colors.echo, 0.04)
      .setStrokeStyle(1, colors.echo, 0.35)
      .setDepth(9);
    this.echoCore = this.add.circle(x, y, 4, colors.echo, 0.55).setDepth(9);
    this.echoName = this.add
      .text(x, y - echoCombatConfig.nameOffsetY, snapshot.name, {
        fontFamily: uiFont.stack,
        fontSize: `${uiFont.sizes.debug}px`,
        color: palette.echo,
      })
      .setOrigin(0.5, 1)
      .setDepth(12);

    this.tweens.add({
      targets: this.echoGlow,
      scaleX: { from: 0.9, to: 1.12 },
      scaleY: { from: 0.9, to: 1.12 },
      alpha: { from: 0.08, to: 0.16 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const orbit = this.echoOrbitDefinition(echo);

    if (orbit === null) {
      return;
    }

    for (let index = 0; index < orbit.orbit.count; index += 1) {
      this.echoOrbitBlades.push(
        this.add
          .circle(x, y, orbit.orbit.bladeRadius, toColor(palette[orbit.color]), 0.9)
          .setStrokeStyle(1, colors.echo, 0.8)
          .setDepth(10),
      );
    }
  }

  private echoOrbitDefinition(echo: EchoState): OrbitWeaponDefinition | null {
    for (const weapon of echo.weapons) {
      const definition: WeaponDefinition = weaponDefinitions[weapon.id];

      if (definition.kind === 'orbit') {
        return definition;
      }
    }

    return null;
  }

  private syncEcho(): void {
    const echo = this.world.echo;
    const glow = this.echoGlow;
    const ring = this.echoRing;
    const inner = this.echoInner;
    const core = this.echoCore;
    const name = this.echoName;

    if (glow === null || ring === null || inner === null || core === null || name === null) {
      return;
    }

    if (echo === null || !echo.entity.active) {
      glow.setVisible(false);
      ring.setVisible(false);
      inner.setVisible(false);
      core.setVisible(false);
      name.setVisible(false);

      for (const blade of this.echoOrbitBlades) {
        blade.setVisible(false);
      }

      return;
    }

    const { x, y } = echo.entity;

    glow.setPosition(x, y).setVisible(true);
    ring.setPosition(x, y).setVisible(true);
    inner.setPosition(x, y).setVisible(true);
    core.setPosition(x, y).setVisible(true);
    name.setPosition(x, y - echoCombatConfig.nameOffsetY).setVisible(true);

    if (this.echoOrbitBlades.length === 0) {
      return;
    }

    const definition = this.echoOrbitDefinition(echo);

    if (definition === null) {
      for (const blade of this.echoOrbitBlades) {
        blade.setVisible(false);
      }

      return;
    }

    const orbitWeapon = echo.weapons.find(
      (weapon) => weaponDefinitions[weapon.id].kind === 'orbit',
    );
    const positions = orbitBladePositions(
      x,
      y,
      definition.orbit.radius,
      definition.orbit.count,
      orbitWeapon?.angle ?? 0,
    );

    this.echoOrbitBlades.forEach((blade, index) => {
      const position = positions[index];

      if (position === undefined) {
        blade.setVisible(false);
        return;
      }

      blade.setPosition(position.x, position.y).setVisible(true);
    });
  }

  /**
   * Draw the Antichronicler's mirror copy.
   *
   * It reuses the Echo silhouette language but in danger red, with the copied
   * Echo name above it. Orbit weapons of the copied build get their blades here
   * so the player can read what the mirror is about to do.
   */
  private syncMirror(): void {
    const mirror = this.world.mirror;

    if (mirror === null) {
      this.mirrorGlow?.setVisible(false);
      this.mirrorRing?.setVisible(false);
      this.mirrorCore?.setVisible(false);
      this.mirrorName?.setVisible(false);

      for (const blade of this.mirrorBlades) {
        blade.setVisible(false);
      }

      return;
    }

    const danger = toColor(palette.danger);

    if (this.mirrorGlow === null || this.mirrorVisualId !== mirror.entity.id) {
      this.destroyMirrorVisuals();
      this.mirrorVisualId = mirror.entity.id;
      this.mirrorGlow = this.add.circle(0, 0, 30, danger, 0.08).setDepth(8);
      this.mirrorRing = this.add
        .circle(0, 0, 20, danger, 0.05)
        .setStrokeStyle(2, danger, 0.65)
        .setDepth(9);
      this.mirrorCore = this.add.circle(0, 0, 5, danger, 0.8).setDepth(9);
      this.mirrorName = this.add
        .text(0, 0, mirror.name, {
          fontFamily: uiFont.stack,
          fontSize: `${uiFont.sizes.debug}px`,
          color: palette.danger,
        })
        .setOrigin(0.5, 1)
        .setDepth(12);

      for (const weapon of mirror.weapons) {
        if (weaponDefinitions[weapon.id].kind === 'orbit') {
          this.mirrorBlades.push(this.add.circle(0, 0, 8, danger, 0.8).setDepth(10));
        }
      }
    }

    const { x, y } = mirror.entity;
    const fade = Math.min(1, mirror.remaining / 1.5);

    this.mirrorGlow
      ?.setPosition(x, y)
      .setVisible(true)
      .setAlpha(0.08 * fade);
    this.mirrorRing?.setPosition(x, y).setVisible(true);
    this.mirrorCore?.setPosition(x, y).setVisible(true);
    this.mirrorName
      ?.setPosition(x, y - 28)
      .setVisible(true)
      .setText(mirror.name)
      .setAlpha(fade);

    let slot = 0;

    for (const weapon of mirror.weapons) {
      const definition = weaponDefinitions[weapon.id];

      if (definition.kind !== 'orbit') {
        continue;
      }

      for (const position of orbitBladePositions(
        x,
        y,
        mirrorConfig.orbitRadius,
        definition.orbit.count,
        weapon.angle,
      )) {
        const blade = this.mirrorBlades[slot];

        if (blade === undefined) {
          break;
        }

        blade
          .setPosition(position.x, position.y)
          .setRadius(definition.orbit.bladeRadius)
          .setFillStyle(toColor(palette[definition.color]), 0.8)
          .setVisible(true);
        slot += 1;
      }
    }

    for (; slot < this.mirrorBlades.length; slot += 1) {
      this.mirrorBlades[slot].setVisible(false);
    }
  }

  private destroyMirrorVisuals(): void {
    this.mirrorGlow?.destroy();
    this.mirrorRing?.destroy();
    this.mirrorCore?.destroy();
    this.mirrorName?.destroy();

    for (const blade of this.mirrorBlades) {
      blade.destroy();
    }

    this.mirrorGlow = null;
    this.mirrorRing = null;
    this.mirrorCore = null;
    this.mirrorName = null;
    this.mirrorBlades = [];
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

  /** Spirits are tinted by their source: weapon summon or the Raise ability. */
  private syncSummons(): void {
    const summons = this.world.summons;

    for (let i = 0; i < this.summonCircles.length; i += 1) {
      const circle = this.summonCircles[i];

      if (i >= summons.length) {
        if (circle.visible) {
          circle.setVisible(false);
        }

        continue;
      }

      const summon = summons[i];

      circle
        .setPosition(summon.entity.x, summon.entity.y)
        .setFillStyle(toColor(palette[summon.profile.color]), 0.9)
        .setVisible(true);
    }
  }

  /**
   * Freeze the room and offer the two post-room portals.
   *
   * The first portal is always an upgrade, the second is a trade-off rolled
   * from the run seed. Picking the upgrade continues into the familiar
   * one-of-three screen; the other rewards apply immediately.
   */
  private showPortals(): void {
    const room = this.world.room;

    if (room === null) {
      this.showVictory();
      return;
    }

    const portals = rollPortals(this.world.seed, room.roomIndex);

    this.phase = 'portal';
    this.cameras.main.stopFollow();
    this.portalChoice = new PortalChoice(this, portals, (portal) => this.choosePortal(portal));

    // An automated run cannot click, so it takes the first portal immediately.
    if (this.botEnabled && portals[0] !== undefined) {
      this.choosePortal(portals[0]);
    }
  }

  private choosePortal(portal: PortalDefinition): void {
    this.portalChoice = null;
    applyPortalReward(this.player, this.world, portal);

    // The last wave room of a biome ends with a mutation offer instead of the
    // usual upgrade; the portal reward itself still applies either way.
    if (this.shouldOfferMutation()) {
      this.showMutationChoice();
      return;
    }

    if (portal.type === 'upgrade') {
      this.showChoice();
      return;
    }

    this.startNextRoom(portal.type === 'elite');
  }

  /** True on the last wave room of a biome while mutation slots remain. */
  private shouldOfferMutation(): boolean {
    const room = this.world.room;

    if (room === null || room.kind !== 'wave') {
      return false;
    }

    if (roomIndexInBiome(room.roomIndex) !== runStructure.waveRoomsPerBiome - 1) {
      return false;
    }

    return mutationCount(this.player) < mutationConfig.maxPerRun;
  }

  /**
   * Offer three mutations at the end of a biome.
   *
   * Mutations share the upgrade card layout, so the same overlay is reused with
   * a different title. An exhausted pool falls back to the normal upgrade roll.
   */
  private showMutationChoice(): void {
    const room = this.world.room;

    if (room === null) {
      this.showVictory();
      return;
    }

    const mutations = createMutationChoice(this.world.seed, room.roomIndex, this.player);

    if (mutations.length === 0) {
      this.showChoice();
      return;
    }

    this.phase = 'choice';
    this.cameras.main.stopFollow();
    this.choice = new UpgradeChoice(
      this,
      mutations.map(upgradeCard),
      (card) => this.chooseMutation(card),
      { title: upgradeUi.mutationTitle, hint: upgradeUi.mutationHint },
    );

    if (this.botEnabled) {
      this.chooseMutation(upgradeCard(mutations[0]));
    }
  }

  private chooseMutation(card: ChoiceCard): void {
    if (card.kind !== 'upgrade') {
      return;
    }

    applyUpgrade(this.player, card.upgrade);
    this.choice = null;
    this.startNextRoom(false);
  }

  /**
   * Freeze the room and offer the post-room upgrade choice.
   *
   * While a weapon slot is free, one card is a new weapon; otherwise all three
   * are passives. A missing room or an empty pool falls back to the milestone-1
   * victory screen, so the scene never traps the player with no way forward.
   */
  private showChoice(): void {
    const room = this.world.room;

    if (room === null) {
      this.showVictory();
      return;
    }

    const cards = createRoomChoice(
      this.world.seed,
      room.roomIndex,
      this.player.stats.get('luck'),
      this.player,
      3 + this.runBonuses.extraChoices,
    );

    if (cards.length === 0) {
      this.showVictory();
      return;
    }

    this.phase = 'choice';
    this.cameras.main.stopFollow();
    this.choice = new UpgradeChoice(this, cards, (card) => this.chooseCard(card));

    if (this.botEnabled) {
      this.chooseCard(cards[0]);
    }
  }

  /** Apply the picked card and start the next room with the same build. */
  private chooseCard(card: ChoiceCard): void {
    if (card.kind === 'weapon') {
      equipWeapon(this.player, card.id);
    } else {
      applyUpgrade(this.player, card.upgrade);
    }

    this.choice = null;
    this.startNextRoom(false);
  }

  /**
   * Carry the build, HP and shards into the next room.
   *
   * `eliteRoom` is set only by the elite portal; it spawns one extra elite at
   * the start of the next wave room.
   */
  private startNextRoom(eliteRoom: boolean): void {
    const roomIndex = (this.world.room?.roomIndex ?? 0) + 1;

    this.choice = null;
    this.portalChoice = null;
    this.scene.restart({
      stats: this.player.stats,
      tags: this.player.tags,
      weaponIds: this.player.weapons.map((weapon) => weapon.id),
      upgradeIds: this.player.upgrades,
      hp: this.player.entity.hp,
      shards: this.world.shardsCollected,
      roomIndex,
      eliteRoom,
      biomeId: this.biomeId,
      characterId: this.characterId,
      revivesLeft: this.player.revives,
      bossesDefeated: this.bossesDefeated,
      echo: this.runEcho,
      metaNodes: this.metaNodes,
      memoryRanks: this.memoryRanks,
      seed: this.runSeed,
    });
  }

  private showVictory(): void {
    this.finish(gameUi.victoryTitle, gameUi.victoryHint, palette.heal, false);
  }

  /**
   * Resolve a boss victory.
   *
   * The first biome's boss opens the Staging Ground with the whole build, so the
   * run continues into the next biome; the final boss ends the run. The boss
   * counter is bumped first, which is what the reward screen pays for.
   */
  private showBossVictory(): void {
    const roomIndex = this.world.room?.roomIndex ?? 0;
    const bossesDefeated = Math.min(runStructure.biomesPerRun, this.bossesDefeated + 1);

    this.bossesDefeated = bossesDefeated;
    this.awardBossProgress();

    if (isRunComplete(biomeIndexForRoom(roomIndex))) {
      this.endRun('victory');
      return;
    }

    this.toStaging(roomIndex);
  }

  /**
   * Pay the first-kill Memory and unlock the boss's character immediately.
   *
   * Doing it here instead of on the run-end screen matters: the Staging Ground
   * lets the player abandon the run with `R`, and the Necromancer must stay
   * unlocked even then. `recordBossDefeat` is idempotent, so a later run-end
   * save cannot pay twice.
   */
  private awardBossProgress(): void {
    const bossId = biomeDefinitions[this.biomeId].bossId;

    if (bossId === null) {
      return;
    }

    const storage = createLocalStorageSaveStorage();
    const { save } = loadSave(storage);
    const result = recordBossDefeat(save, bossId);

    if (result.changed && !writeSave(storage, result.save)) {
      console.warn('[progress] storage is unavailable; boss unlocks apply to this session only');
    }

    this.bossReward = { memoryGained: result.memoryGained, unlocked: result.unlocked };
  }

  /**
   * Move to the safe room between biomes.
   *
   * The Staging Ground receives the live build by reference (`StatBlock`,
   * `TagCounter`) plus ids for the snapshot, so the next biome starts exactly
   * where this one stopped. The run ends only through `endRun`.
   */
  private toStaging(roomIndex: number): void {
    const nextRoomIndex = roomIndex + 1;

    this.phase = 'over';
    this.bossHud.hide();
    this.hud.hideTimer();
    this.cameras.main.stopFollow();

    this.scene.start(SceneKey.Staging, {
      hp: this.player.entity.hp,
      maxHp: this.player.entity.maxHp,
      shards: this.world.shardsCollected,
      weaponIds: this.player.weapons.map((weapon) => weapon.id),
      upgradeIds: this.player.upgrades,
      stats: this.player.stats,
      tags: this.player.tags,
      echo: this.runEcho,
      metaNodes: this.metaNodes,
      memoryRanks: this.memoryRanks,
      seed: this.runSeed,
      characterId: this.characterId,
      revivesLeft: this.player.revives,
      memoryGained: this.bossReward.memoryGained,
      unlockedCharacters: this.bossReward.unlocked,
      withEcho: this.world.echo !== null,
      resonance: this.world.resonance !== null,
      nextRoomIndex,
      bossesDefeated: this.bossesDefeated,
      clearedBiomeId: this.biomeId,
      nextBiomeId: biomeIdForRoom(nextRoomIndex),
    });
  }

  /**
   * Hand the finished run to the run-end screen.
   *
   * The death and victory screens are one scene with an `outcome`: it animates
   * the Echo birth, pays meta shards and offers the next step. Passing the run
   * data here keeps the combat scene free of meta and save concerns.
   */
  private endRun(outcome: RunOutcome): void {
    const room = this.world.room;

    this.phase = 'over';
    this.bossHud.hide();
    this.cameras.main.stopFollow();

    this.scene.start(SceneKey.RunEnd, {
      outcome,
      shards: this.world.shardsCollected,
      roomIndex: room?.roomIndex ?? 0,
      bossesDefeated: this.bossesDefeated,
      weaponIds: this.player.weapons.map((weapon) => weapon.id),
      upgradeIds: this.player.upgrades,
      tags: this.player.tags.snapshot(),
      characterId: this.characterId,
      revivesLeft: this.player.revives,
      memoryGained: this.bossReward.memoryGained,
      unlockedCharacters: this.bossReward.unlocked,
      withEcho: this.world.echo !== null,
      resonance: this.world.resonance !== null,
      hp: this.player.entity.hp,
      maxHp: this.player.entity.maxHp,
    });
  }

  private finish(title: string, hint: string, color: string, hidePlayer: boolean): void {
    this.phase = 'over';

    this.bossHud.hide();

    if (this.world.room?.kind === 'boss') {
      this.hud.hideTimer();
    }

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

/** Fill `{token}` slots in a copy template. */
function replaceTokens(template: string, tokens: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, token: string) => tokens[token] ?? match);
}
