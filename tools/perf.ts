import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * Profiling harness for task 5.8.
 *
 * Loads the dev server in a headed Chromium, fills one room with 150 tanky
 * enemies and a support-heavy loadout, then measures real `requestAnimationFrame`
 * deltas with Chrome's CPU throttling applied. The throttled run is a stand-in
 * for a weak laptop, not a measurement on real hardware: the report says so.
 *
 * Usage:
 *   npm.cmd run dev                     # in another terminal
 *   npm.cmd run perf -- --rate=4        # 4x CPU throttle, 10 s sample
 *
 * Flags: `--rate=1..10`, `--seconds=10`, `--warmup=3000`, `--profile=4000`,
 * `--url=http://127.0.0.1:5173`.
 */

interface GameLike {
  loop: { actualFps: number };
  renderer?: {
    type?: number;
    gl?: WebGLRenderingContext;
  };
  scene: {
    getScenes(active: boolean): { sys: { settings: { key: string } } }[];
    getScene(key: string): unknown;
  };
  textures?: { list?: Record<string, unknown> };
}

interface WorldLike {
  player: {
    entity: { x: number; y: number; hp: number; maxHp: number };
    invulnerableFor: number;
    weapons: { id: string }[];
  };
  enemies: unknown[];
  projectiles: unknown[];
  shards: unknown[];
  time: number;
}

interface SceneLike {
  world: WorldLike;
  phase?: string;
  children?: { list?: unknown[] };
}

interface Measurement {
  deltas: number[];
  times: number[];
  loopFps: number;
  enemies: number;
  projectiles: number;
  maxProjectiles: number;
  shards: number;
  objects: number;
  drawCalls: number;
  textures: number;
  heapBytes: number;
  simTime: number;
}

interface Diagnostics {
  rendererType: number;
  glRenderer: string;
  visibility: string;
  focused: boolean;
  phase: string;
  roomStatus: string;
  weapons: string[];
  alive: boolean;
  attackCount: number;
  cooldowns: number[];
  player: { x: number; y: number };
  camera: { scrollX: number; scrollY: number; zoom: number };
  enemySample: { x: number; y: number; active: boolean; hp: number }[];
  spriteSample: { visible: boolean; x: number; y: number; alpha: number; key: string }[];
  activeEnemies: number;
  effects: number;
  puddles: number;
  summons: number;
  hazards: number;
  cpuProbeMs: number;
}

interface Summary {
  rate: number;
  seconds: number;
  fps: number;
  low1Fps: number;
  p95Fps: number;
  medianFrameMs: number;
  worstFrameMs: number;
  longFrames: number;
  loopFps: number;
  enemies: number;
  projectiles: number;
  maxProjectiles: number;
  shards: number;
  objects: number;
  drawCallsPerFrame: number;
  textures: number;
  heapMb: number;
  simTime: number;
  perSecondFps: number[];
  diagnostics: Diagnostics;
}

interface ProfileEntry {
  name: string;
  ms: number;
  pct: number;
}

function argNumber(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));

  if (found === undefined) {
    return fallback;
  }

  const parsed = Number(found.slice(prefix.length));

  return Number.isFinite(parsed) ? parsed : fallback;
}

function argString(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));

  return found === undefined ? fallback : found.slice(prefix.length);
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) {
    return 0;
  }

  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * fraction));

  return sorted[index];
}

function summarize(
  rate: number,
  seconds: number,
  measurement: Measurement,
  diagnostics: Diagnostics,
): Summary {
  const frames = measurement.deltas;
  const totalMs = frames.reduce((sum, delta) => sum + delta, 0);
  const fps = totalMs > 0 ? (frames.length * 1000) / totalMs : 0;
  // The first delta starts at the measurement call, not at a previous frame.
  const sorted = frames.slice(1).sort((left, right) => left - right);
  const p99 = percentile(sorted, 0.99);
  const p95 = percentile(sorted, 0.95);
  const perSecondFps: number[] = new Array(Math.max(1, Math.ceil(seconds))).fill(0);

  for (const time of measurement.times) {
    const bucket = Math.min(perSecondFps.length - 1, Math.floor(time / 1000));

    perSecondFps[bucket] += 1;
  }

  return {
    rate,
    seconds,
    fps,
    low1Fps: p99 > 0 ? 1000 / p99 : 0,
    p95Fps: p95 > 0 ? 1000 / p95 : 0,
    medianFrameMs: percentile(sorted, 0.5),
    worstFrameMs: sorted.length > 0 ? sorted[sorted.length - 1] : 0,
    longFrames: sorted.filter((delta) => delta > 50).length,
    loopFps: measurement.loopFps,
    enemies: measurement.enemies,
    projectiles: measurement.projectiles,
    maxProjectiles: measurement.maxProjectiles,
    shards: measurement.shards,
    objects: measurement.objects,
    drawCallsPerFrame: frames.length > 0 ? measurement.drawCalls / frames.length : 0,
    textures: measurement.textures,
    heapMb: measurement.heapBytes / (1024 * 1024),
    simTime: measurement.simTime,
    perSecondFps,
    diagnostics,
  };
}

async function activeScene(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;

    if (game === undefined) {
      return null;
    }

    const scenes = game.scene.getScenes(true);
    const last = scenes[scenes.length - 1];

    return last?.sys.settings.key ?? null;
  });
}

async function waitForScene(page: Page, key: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if ((await activeScene(page)) === key) {
      return;
    }

    await page.waitForTimeout(150);
  }

  throw new Error(`scene ${key} did not start in ${timeoutMs} ms`);
}

/** Hold a key for longer than a Phaser frame: `keyboard.press` is lost. */
async function hold(page: Page, key: string, holdMs = 150): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(holdMs);
  await page.keyboard.up(key);
}

/**
 * Replace the room with a deterministic stress scene.
 *
 * The enemies are crawlers with inflated HP so they stay alive for the whole
 * measurement; they are arranged in five rings around the arena centre so the
 * camera sees all 150 sprites at once. The loadout mixes projectiles, an
 * explosion, pools and orbit blades — the busiest support combination the game
 * ships in four slots.
 */
async function stress(page: Page): Promise<{ enemies: number }> {
  return page.evaluate(async () => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scene = game?.scene.getScene('GameScene') as unknown as SceneLike | undefined;

    if (game === undefined || scene === undefined) {
      throw new Error('GameScene is not available');
    }

    // Non-literal specifiers keep `tsc` from resolving Vite's dev URLs.
    const enemyUrl = '/src/sim/enemy.ts';
    const weaponUrl = '/src/sim/weapon.ts';
    const enemyModule = (await import(enemyUrl)) as {
      spawnEnemy(
        world: WorldLike,
        kind: string,
        x: number,
        y: number,
      ): { entity: { hp: number; maxHp: number }; speed: number } | null;
      despawnEnemy(world: WorldLike, enemy: unknown): boolean;
    };
    const weaponModule = (await import(weaponUrl)) as {
      equipWeapon(player: WorldLike['player'], id: string): boolean;
    };

    const world = scene.world;
    const player = world.player;

    for (const enemy of [...world.enemies]) {
      enemyModule.despawnEnemy(world, enemy);
    }

    player.entity.x = 800;
    player.entity.y = 600;
    player.entity.hp = player.entity.maxHp;
    player.invulnerableFor = 1e9;

    for (let index = 0; index < 150; index += 1) {
      const angle = (Math.PI * 2 * index) / 150;
      const ring = 1 + (index % 5);
      const radius = 60 + ring * 55;
      const enemy = enemyModule.spawnEnemy(
        world,
        'crawler',
        player.entity.x + Math.cos(angle) * radius,
        player.entity.y + Math.sin(angle) * radius,
      );

      if (enemy !== null) {
        enemy.entity.hp = 50_000;
        enemy.entity.maxHp = 50_000;
        // Freeze the ring: enemies stay spread out, so projectiles actually
        // fly, explode and leave pools instead of hitting a stack at zero range.
        enemy.speed = 0;
      }
    }

    player.weapons.length = 0;

    for (const id of ['sparkWand', 'fireball', 'thorns', 'orbitBlades']) {
      weaponModule.equipWeapon(player, id);
    }

    return { enemies: world.enemies.length };
  });
}

async function diagnose(page: Page): Promise<Diagnostics> {
  return page.evaluate(() => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scene = game?.scene.getScene('GameScene') as unknown as SceneLike | undefined;

    if (game === undefined || scene === undefined) {
      throw new Error('GameScene is not active');
    }

    let glRenderer = 'unknown';

    try {
      const gl = game.renderer?.gl;

      if (gl !== undefined) {
        const extension = gl.getExtension('WEBGL_debug_renderer_info') as {
          UNMASKED_RENDERER_WEBGL: number;
        } | null;

        if (extension !== null) {
          glRenderer = String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL));
        }
      }
    } catch {
      glRenderer = 'unavailable';
    }

    const sceneLike = scene as unknown as SceneLike & {
      cameras?: { main: { scrollX: number; scrollY: number; zoom: number } };
      enemySprites?: {
        visible: boolean;
        x: number;
        y: number;
        alpha: number;
        texture: { key: string };
      }[];
      player?: { attackCount?: number };
    };
    const player = scene.world.player as unknown as {
      attackCount?: number;
      entity: { x: number; y: number };
      weapons: { cooldown: number }[];
    };

    const probeStart = performance.now();
    let probe = 0;

    for (let index = 0; index < 4_000_000; index += 1) {
      probe += index % 7;
    }

    const cpuProbeMs = performance.now() - probeStart;

    void probe;
    const world = scene.world as unknown as {
      enemies: { entity: { active: boolean } }[];
      effects?: unknown[];
      puddles?: unknown[];
      summons?: unknown[];
      hazards?: unknown[];
    };

    return {
      rendererType: game.renderer?.type ?? 0,
      glRenderer,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      phase: scene.phase ?? '',
      roomStatus: (scene.world as unknown as { room?: { status?: string } }).room?.status ?? '',
      weapons: scene.world.player.weapons.map((weapon) => weapon.id),
      alive: scene.world.player.entity.hp > 0,
      attackCount: sceneLike.player?.attackCount ?? -1,
      cooldowns: player.weapons.map((weapon) => weapon.cooldown),
      player: { x: player.entity.x, y: player.entity.y },
      camera: {
        scrollX: sceneLike.cameras?.main.scrollX ?? 0,
        scrollY: sceneLike.cameras?.main.scrollY ?? 0,
        zoom: sceneLike.cameras?.main.zoom ?? 1,
      },
      enemySample: scene.world.enemies.slice(0, 3).map((enemy) => {
        const entity = (
          enemy as unknown as { entity: { x: number; y: number; active: boolean; hp: number } }
        ).entity;

        return { x: entity.x, y: entity.y, active: entity.active, hp: entity.hp };
      }),
      spriteSample: (sceneLike.enemySprites ?? []).slice(0, 3).map((sprite) => ({
        visible: sprite.visible,
        x: sprite.x,
        y: sprite.y,
        alpha: sprite.alpha,
        key: sprite.texture.key,
      })),
      activeEnemies: world.enemies.filter((enemy) => enemy.entity.active).length,
      effects: world.effects?.length ?? 0,
      puddles: world.puddles?.length ?? 0,
      summons: world.summons?.length ?? 0,
      hazards: world.hazards?.length ?? 0,
      cpuProbeMs,
    };
  });
}

async function measure(page: Page, seconds: number): Promise<Measurement> {
  return page.evaluate(async (sampleSeconds: number) => {
    const game = (window as unknown as { __echoGame?: GameLike }).__echoGame;
    const scene = game?.scene.getScene('GameScene') as unknown as SceneLike | undefined;

    if (game === undefined || scene === undefined) {
      throw new Error('GameScene is not active');
    }

    // Count real draw calls per frame: Phaser 3.90 has no three.js-like
    // `renderer.info`, so the two draw entry points are wrapped for the sample.
    const gl = game.renderer?.gl;
    const counters = { calls: 0 };
    const originalDrawArrays = gl?.drawArrays.bind(gl);
    const originalDrawElements = gl?.drawElements.bind(gl);

    if (
      gl !== undefined &&
      originalDrawArrays !== undefined &&
      originalDrawElements !== undefined
    ) {
      gl.drawArrays = (...args: Parameters<WebGLRenderingContext['drawArrays']>): void => {
        counters.calls += 1;
        originalDrawArrays(...args);
      };
      gl.drawElements = (...args: Parameters<WebGLRenderingContext['drawElements']>): void => {
        counters.calls += 1;
        originalDrawElements(...args);
      };
    }

    const deltas: number[] = [];
    const times: number[] = [];
    const started = performance.now();
    let last = started;
    let maxProjectiles = scene.world.projectiles.length;

    await new Promise<void>((resolve) => {
      const tick = (now: number): void => {
        const elapsed = now - started;

        deltas.push(now - last);
        times.push(elapsed);
        last = now;
        maxProjectiles = Math.max(maxProjectiles, scene.world.projectiles.length);

        if (elapsed >= sampleSeconds * 1000) {
          resolve();
          return;
        }

        requestAnimationFrame(tick);
      };

      requestAnimationFrame(tick);
    });

    if (
      gl !== undefined &&
      originalDrawArrays !== undefined &&
      originalDrawElements !== undefined
    ) {
      gl.drawArrays = originalDrawArrays;
      gl.drawElements = originalDrawElements;
    }

    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;

    return {
      deltas,
      times,
      loopFps: game.loop.actualFps,
      enemies: scene.world.enemies.length,
      projectiles: scene.world.projectiles.length,
      maxProjectiles,
      shards: scene.world.shards.length,
      objects: scene.children?.list?.length ?? 0,
      drawCalls: counters.calls,
      textures: Object.keys(game.textures?.list ?? {}).length,
      heapBytes: heap?.usedJSHeapSize ?? 0,
      simTime: scene.world.time,
    };
  }, seconds);
}

interface ProfileNode {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number };
}

interface Profile {
  nodes: ProfileNode[];
  samples: number[];
  timeDeltas: number[];
}

function topProfileEntries(profile: Profile, limit = 12): ProfileEntry[] {
  const frames = new Map<number, ProfileNode['callFrame']>();

  for (const node of profile.nodes) {
    frames.set(node.id, node.callFrame);
  }

  const selfTime = new Map<string, number>();
  let total = 0;

  for (let index = 0; index < profile.samples.length; index += 1) {
    const frame = frames.get(profile.samples[index]);
    const delta = profile.timeDeltas[index] ?? 0;

    if (frame === undefined) {
      continue;
    }

    const file = frame.url.length > 0 ? frame.url.split('/').pop() : '(native)';
    const key = `${frame.functionName.length > 0 ? frame.functionName : '(anonymous)'} @ ${file}:${frame.lineNumber + 1}`;

    selfTime.set(key, (selfTime.get(key) ?? 0) + delta);
    total += delta;
  }

  return [...selfTime.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([name, microseconds]) => ({
      name,
      ms: microseconds / 1000,
      pct: total > 0 ? (microseconds / total) * 100 : 0,
    }));
}

async function collectProfile(
  context: BrowserContext,
  page: Page,
  profileMs: number,
): Promise<ProfileEntry[]> {
  const cdp = await context.newCDPSession(page);

  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  await page.waitForTimeout(profileMs);

  const result = (await cdp.send('Profiler.stop')) as { profile: Profile };

  return topProfileEntries(result.profile);
}

const DEFAULT_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

function chromePath(): string {
  return argString('chrome', DEFAULT_CHROME).replaceAll('/', '\\');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForCdp(port: number, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);

      if (response.ok) {
        return;
      }
    } catch {
      // Chrome is still starting.
    }

    await sleep(250);
  }

  throw new Error(`Chrome did not open CDP on port ${port}`);
}

async function main(): Promise<void> {
  const rate = Math.max(1, Math.round(argNumber('rate', 4)));
  const seconds = Math.max(2, Math.round(argNumber('seconds', 10)));
  const warmup = Math.max(0, Math.round(argNumber('warmup', 3000)));
  const profileMs = Math.max(0, Math.round(argNumber('profile', 4000)));
  const baseUrl = argString('url', 'http://127.0.0.1:5173');
  const port = Math.max(1024, Math.round(argNumber('port', 9333)));
  const errors: string[] = [];
  const profileDir = resolve('test-results', `perf-profile-${process.pid}`);

  mkdirSync(profileDir, { recursive: true });

  // Launch the installed Chrome directly instead of Playwright's bundle: the
  // anti-occlusion flag has to survive into the real command line, and the
  // skill `headed-chrome-fps-no-throttle` uses this exact recipe.
  const chrome = spawn(
    chromePath(),
    [
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${port}`,
      '--window-size=1280,720',
      '--window-position=40,40',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion',
      `${baseUrl}/?debug=1`,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  chrome.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(`[chrome] ${String(chunk)}`);
  });
  chrome.on('exit', (code) => {
    console.info(`[perf] chrome exited with ${String(code)}`);
  });

  let browser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | undefined;

  try {
    await waitForCdp(port);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);

    const context = browser.contexts()[0];

    if (context === undefined) {
      throw new Error('Chrome did not expose a browser context');
    }

    const pages = context.pages();
    const page =
      pages.find((candidate) => candidate.url().startsWith(baseUrl)) ??
      pages[0] ??
      (await context.newPage());

    page.on('console', (message) => {
      const url = message.location().url;

      if (message.type() === 'error' && !url.includes('/favicon.ico')) {
        errors.push(`${message.text()} (${url})`);
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));

    const cdp = await context.newCDPSession(page);

    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp.send('Page.bringToFront');
    await page.waitForSelector('#game-root canvas');

    const canvas = await page.locator('#game-root canvas').boundingBox();

    if (canvas !== null) {
      await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    }

    await waitForScene(page, 'HubScene');
    await page.waitForTimeout(250);
    await hold(page, 'Space');
    await waitForScene(page, 'GameScene');

    const setup = await stress(page);

    await cdp.send('Page.bringToFront');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.waitForTimeout(warmup);

    const diagnostics = await diagnose(page);
    const measurement = await measure(page, seconds);
    const after = await diagnose(page);
    const summary = summarize(rate, seconds, measurement, diagnostics);
    const profile = profileMs > 0 ? await collectProfile(context, page, profileMs) : [];

    await page.screenshot({ path: `test-results/perf-${rate}x.png` });

    const jsonPath = `test-results/perf-${rate}x.json`;

    writeFileSync(
      jsonPath,
      JSON.stringify({ setup, summary, profile, errors, after }, null, 2),
      'utf8',
    );

    console.info(
      `[perf] ${rate}x cpu | fps ${summary.fps.toFixed(1)} | 1% low ${summary.low1Fps.toFixed(1)} | ` +
        `p95 ${summary.p95Fps.toFixed(1)} | frame ${summary.medianFrameMs.toFixed(2)} ms | ` +
        `worst ${summary.worstFrameMs.toFixed(1)} ms (${summary.longFrames} >50ms) | ` +
        `phaser ${summary.loopFps.toFixed(1)}`,
    );
    console.info(
      `[perf] enemies ${summary.enemies} | projectiles ${summary.projectiles} (max ${summary.maxProjectiles}) | ` +
        `objects ${summary.objects} | draws/frame ${summary.drawCallsPerFrame.toFixed(0)} | ` +
        `textures ${summary.textures} | heap ${summary.heapMb.toFixed(1)} MB | sim ${summary.simTime.toFixed(1)} s`,
    );
    console.info(
      `[perf] renderer ${summary.diagnostics.rendererType} (${summary.diagnostics.glRenderer}) | ` +
        `visibility ${summary.diagnostics.visibility} | focused ${summary.diagnostics.focused} | ` +
        `weapons ${summary.diagnostics.weapons.join(',')} | phase ${summary.diagnostics.phase}`,
    );
    console.info(`[perf] per second fps: ${summary.perSecondFps.join(' ')}`);
    console.info(
      `[diag] attackCount ${summary.diagnostics.attackCount} cooldowns ${summary.diagnostics.cooldowns
        .map((value) => value.toFixed(2))
        .join(',')} player ${JSON.stringify(summary.diagnostics.player)} camera ${JSON.stringify(
        summary.diagnostics.camera,
      )}`,
    );
    console.info(
      `[diag] enemies ${JSON.stringify(summary.diagnostics.enemySample)} sprites ${JSON.stringify(
        summary.diagnostics.spriteSample,
      )}`,
    );
    console.info(
      `[diag] after activeEnemies ${after.activeEnemies} effects ${after.effects} puddles ${after.puddles} ` +
        `summons ${after.summons} hazards ${after.hazards} cpuProbe ${after.cpuProbeMs.toFixed(1)} ms ` +
        `(before ${diagnostics.cpuProbeMs.toFixed(1)} ms) phase ${after.phase} room ${after.roomStatus}`,
    );

    for (const entry of profile) {
      console.info(
        `[profile] ${entry.pct.toFixed(1).padStart(5)}%  ${entry.ms.toFixed(0).padStart(5)} ms  ${entry.name}`,
      );
    }

    if (errors.length > 0) {
      console.info(`[perf] console errors: ${errors.join(' | ')}`);
    }

    console.info(`[perf] wrote ${jsonPath}`);
  } finally {
    await browser?.close().catch(() => undefined);
    chrome.kill();
    await sleep(1500);

    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // Chrome may still hold a lock on the profile; the directory is gitignored.
    }
  }
}

await main();
