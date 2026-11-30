import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Shared helpers for the Playwright specs (task 5.6).
 *
 * The game renders into a canvas, so assertions read the dev-only
 * `window.__echoGame` handle instead of the DOM. The handle exists only in the
 * Vite dev build (`import.meta.env.DEV`), which is exactly what these tests run
 * against. No production code is added for the tests beyond the documented
 * `?speed` / `?bot` switches.
 */

interface SceneLike {
  sys: { settings: { key: string } };
}

interface SceneManagerLike {
  getScenes(active?: boolean): SceneLike[];
  getScene(key: string): unknown;
}

interface GameLike {
  loop: { actualFps: number };
  scene: SceneManagerLike;
}

interface DevWorld {
  player: { alive: boolean; entity: { hp: number; maxHp: number } } | null;
  enemies: readonly unknown[];
  echo: unknown;
  room: { roomIndex: number; kind: string; status: string } | null;
  time: number;
  shardsCollected: number;
}

interface DevGameScene {
  world: DevWorld;
}

interface DevHubScene {
  echoes: readonly unknown[];
  echoIndex: number | null;
}

/** Serializable snapshot of the combat scene, read once per assertion. */
export interface GameSnapshot {
  /** Active scene key, or null before/after the game scene. */
  scene: string | null;
  alive: boolean;
  hp: number;
  maxHp: number;
  roomIndex: number;
  roomKind: string | null;
  roomStatus: string | null;
  /** Simulated seconds; advances only while the run is live. */
  simTime: number;
  enemies: number;
  shards: number;
  /** True when the hub's Echo joined this run. */
  hasEcho: boolean;
  fps: number;
}

/** The parts of the saved document these tests care about. */
export interface SaveSnapshot {
  schemaVersion: number;
  runs: number;
  shards: number;
  memory: number;
  echoes: { name: string; createdAt: number; depthReached: number }[];
}

/** Hub state after the save is loaded again. */
export interface HubSnapshot {
  echoes: number;
  echoIndex: number | null;
}

export async function activeScene(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scenes = game?.scene.getScenes(true) ?? [];
    const active = scenes[scenes.length - 1];

    return active?.sys.settings.key ?? null;
  });
}

export async function readGame(page: Page): Promise<GameSnapshot> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scenes = game?.scene.getScenes(true) ?? [];
    const active = scenes[scenes.length - 1];
    const scene = game?.scene.getScene('GameScene') as unknown as DevGameScene | undefined;

    if (scene === undefined || scene.world === undefined) {
      return {
        scene: active?.sys.settings.key ?? null,
        alive: false,
        hp: 0,
        maxHp: 0,
        roomIndex: 0,
        roomKind: null,
        roomStatus: null,
        simTime: 0,
        enemies: 0,
        shards: 0,
        hasEcho: false,
        fps: game?.loop.actualFps ?? 0,
      };
    }

    const { world } = scene;

    return {
      scene: active?.sys.settings.key ?? null,
      alive: world.player?.alive ?? false,
      hp: world.player?.entity.hp ?? 0,
      maxHp: world.player?.entity.maxHp ?? 0,
      roomIndex: world.room?.roomIndex ?? 0,
      roomKind: world.room?.kind ?? null,
      roomStatus: world.room?.status ?? null,
      simTime: world.time,
      enemies: world.enemies.length,
      shards: world.shardsCollected,
      hasEcho: world.echo !== null,
      fps: game?.loop.actualFps ?? 0,
    };
  });
}

export async function readHub(page: Page): Promise<HubSnapshot> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scene = game?.scene.getScene('HubScene') as unknown as DevHubScene | undefined;

    return {
      echoes: scene?.echoes.length ?? 0,
      echoIndex: scene?.echoIndex ?? null,
    };
  });
}

export async function readFps(page: Page): Promise<number> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;

    return game?.loop.actualFps ?? 0;
  });
}

export async function readSave(page: Page): Promise<SaveSnapshot | null> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('echo.save');

    if (raw === null) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as {
        schemaVersion?: unknown;
        meta?: { shards?: unknown; memory?: unknown };
        progress?: { runs?: unknown };
        echoes?: { name?: unknown; createdAt?: unknown; depthReached?: unknown }[];
      };
      const echoes = Array.isArray(parsed.echoes) ? parsed.echoes : [];

      return {
        schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 0,
        runs: typeof parsed.progress?.runs === 'number' ? parsed.progress.runs : 0,
        shards: typeof parsed.meta?.shards === 'number' ? parsed.meta.shards : 0,
        memory: typeof parsed.meta?.memory === 'number' ? parsed.meta.memory : 0,
        echoes: echoes.map((echo) => ({
          name: typeof echo.name === 'string' ? echo.name : '',
          createdAt: typeof echo.createdAt === 'number' ? echo.createdAt : 0,
          depthReached: typeof echo.depthReached === 'number' ? echo.depthReached : 0,
        })),
      };
    } catch {
      return null;
    }
  });
}

/** Kill the current run through the dev handle so the Echo path is testable. */
export async function forceDeath(page: Page): Promise<void> {
  await page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scene = game?.scene.getScene('GameScene') as unknown as
      { player?: { alive: boolean; entity: { hp: number } } } | undefined;

    if (scene?.player === undefined) {
      throw new Error('GameScene.player is unavailable; is the dev handle exposed?');
    }

    scene.player.alive = false;
    scene.player.entity.hp = 0;
  });
}

/**
 * Collect console errors and uncaught exceptions for a test.
 *
 * Vite serves no favicon, so Chromium's 404 for `/favicon.ico` is filtered: it
 * is a missing decorative file, not a game failure. Everything else counts.
 */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on('console', (message) => {
    if (message.type() !== 'error') {
      return;
    }

    const text = message.text();

    if (text.includes('/favicon.ico')) {
      return;
    }

    errors.push(`console: ${text}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  return errors;
}

export async function waitForScene(page: Page, key: string, timeout = 20_000): Promise<void> {
  await expect.poll(() => activeScene(page), { timeout, intervals: [100, 200, 500] }).toBe(key);
}

/**
 * Press a key for long enough to survive one Phaser update.
 *
 * `keyboard.press` sends keydown and keyup in the same tick; Phaser's `Key`
 * resets `_justDown` on keyup, so a scene that polls `JustDown` would never see
 * the press. Holding the key for a few frames matches a human tap.
 */
export async function press(page: Page, key: string, holdMs = 120): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(holdMs);
  await page.keyboard.up(key);
}

/** Open the page, pass the boot screen and wait for the hub. */
export async function openHub(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await page.waitForSelector('#game-root canvas');
  // The boot screen starts on any pointer gesture; the click is also what
  // unlocks Web Audio in a real browser.
  await page.mouse.click(640, 360);
  await waitForScene(page, 'HubScene');
  // The hub binds its keys in `create`; give that a frame before pressing Space.
  await page.waitForTimeout(250);
}

/** Boot, choose the default build in the hub and start the run. */
export async function startRun(page: Page, query = ''): Promise<void> {
  await openHub(page, query);
  await press(page, 'Space');
  await waitForScene(page, 'GameScene');
}
