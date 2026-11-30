/**
 * Landing-page capture harness (task 6.1).
 *
 * Drives the real game in headless Chromium against the Vite dev server and
 * produces the stills and the raw screencast frames used by the one-pager in
 * `public/landing/`. Nothing is staged: the script boots the same build the
 * player gets, presses real keys and reads the dev-only `__echoGame` handle
 * (the e2e suite uses it too). The only shortcut is fast-forwarding the room
 * timer to reach the upgrade screen without waiting 45 seconds.
 *
 * Usage:
 *   node tools/landing-shots.ts   # stills -> public/landing, frames -> test-results/landing-frames
 *   python tools/landing-gif.py   # frames -> public/landing/*.gif (needs Pillow)
 *
 * The seeded save only fills the hub with material that a normal profile would
 * eventually have: three Echoes, a few meta nodes and unlocked characters.
 */

import { chromium } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const PORT = 5199;
const OUTPUT_DIR = resolve('public/landing');
const FRAME_DIR = resolve('test-results/landing-frames');

/** One captured screencast frame; `ts` is the CDP timestamp in seconds. */
interface CapturedFrame {
  readonly data: string;
  readonly ts: number;
}

/** The fields of `Page.screencastFrame` this harness reads. */
interface ScreencastFramePayload {
  readonly data: string;
  readonly sessionId: number;
  readonly metadata: { readonly timestamp?: number };
}

/** A profile that already earned a few runs, so the hub is not empty. */
const seedSave = {
  schemaVersion: 9,
  meta: {
    shards: 412,
    memory: 3,
    purchasedNodes: ['sturdyBones', 'swiftStep', 'whetstone', 'fortune', 'wideChoice'],
  },
  echoes: [
    {
      character: 'chronicler',
      weapons: ['sparkWand', 'chainLightning'],
      upgrades: ['wideMagnet', 'stormFocus', 'greaterPierce'],
      tags: { fire: 0, poison: 1, lightning: 9, summon: 2, guard: 1 },
      depthReached: 6,
      createdAt: 1_700_000_600_000,
    },
    {
      character: 'pyromancer',
      weapons: ['fireball', 'fireTrail', 'orbitBlades'],
      upgrades: ['emberCore', 'glassCannon', 'emberHeart'],
      tags: { fire: 12, poison: 1, lightning: 0, summon: 0, guard: 2 },
      depthReached: 4,
      createdAt: 1_700_000_400_000,
    },
    {
      character: 'warden',
      weapons: ['orbitBlades', 'thorns'],
      upgrades: ['ironGuard', 'thickHide'],
      tags: { fire: 2, poison: 0, lightning: 0, summon: 0, guard: 10 },
      depthReached: 2,
      createdAt: 1_700_000_200_000,
    },
  ],
  hub: { characterId: 'chronicler', selectedEchoAt: null, noEcho: false, seedMode: 'default' },
  progress: {
    characters: ['chronicler', 'pyromancer', 'necromancer', 'warden'],
    bosses: [],
    achievements: [],
    runs: 6,
    memoryRanks: 1,
  },
  settings: { musicVolume: 0.6, sfxVolume: 0.8, muted: true },
  effects: { screenShake: true, damageNumbers: true },
  tutorial: { seen: ['controls', 'danger', 'echo'] },
};

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

/** Key of the top-most active scene, mirroring `e2e/support.ts`. */
async function activeScene(page: Page): Promise<string | null> {
  const key = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scenes = game ? game.scene.getScenes(true) : [];
    const active = scenes[scenes.length - 1];
    return active ? active.sys.settings.key : null;
  })()`);

  return (key as string | null) ?? null;
}

async function waitForScene(page: Page, expected: string, timeoutMs = 25_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if ((await activeScene(page)) === expected) {
      return;
    }

    await sleep(120);
  }

  throw new Error(`scene ${expected} did not start within ${timeoutMs} ms`);
}

/** Phase of the combat scene: combat / portal / choice / over / paused. */
async function combatPhase(page: Page): Promise<string | null> {
  const phase = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    return scene && typeof scene.phase === 'string' ? scene.phase : null;
  })()`);

  return (phase as string | null) ?? null;
}

async function waitForPhase(page: Page, expected: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if ((await combatPhase(page)) === expected) {
      return;
    }

    await sleep(100);
  }

  throw new Error(`combat phase ${expected} did not appear within ${timeoutMs} ms`);
}

/** Hold a key long enough for Phaser to see it in a fixed step. */
async function press(page: Page, key: string, holdMs = 130): Promise<void> {
  await page.keyboard.down(key);
  await sleep(holdMs);
  await page.keyboard.up(key);
}

async function shoot(page: Page, name: string): Promise<void> {
  const path = resolve(OUTPUT_DIR, name);
  await page.screenshot({ path });
  console.info(`[shots] wrote ${path}`);
}

/**
 * Retype the hub Echo names so the log proves what the screenshot shows.
 *
 * The seeded document has no names: the store regenerates them from tags and
 * depth while sanitising, exactly like a real save written by an older build.
 */
async function logEchoes(page: Page): Promise<void> {
  const names = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const hub = game ? game.scene.getScene('HubScene') : null;
    const echoes = hub && Array.isArray(hub.echoes) ? hub.echoes : [];
    return echoes.map((echo) => echo.name + ' / depth ' + echo.depthReached);
  })()`);

  console.info(`[shots] hub echoes: ${JSON.stringify(names)}`);
}

/** True while the combat player is alive; the run ends otherwise. */
async function isPlayerAlive(page: Page): Promise<boolean> {
  const alive = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    return scene && scene.player ? scene.player.alive === true : false;
  })()`);

  return alive === true;
}

/**
 * Walk in a square and dash on every leg.
 *
 * Steered play matters: an idle player leaves the arena empty, and a landing
 * shot of an empty arena would misrepresent the game.
 */
async function warmUp(page: Page, totalMs: number): Promise<void> {
  const keys = ['d', 'w', 'a', 's'];
  const deadline = Date.now() + totalMs;
  let leg = 0;

  while (Date.now() < deadline) {
    const key = keys[leg % keys.length];
    leg += 1;
    await page.keyboard.down(key);
    await sleep(900);
    await press(page, 'Space', 90);
    await sleep(500);
    await page.keyboard.up(key);

    if (!(await isPlayerAlive(page))) {
      throw new Error('the player died during the warm-up; the shot would be empty');
    }
  }
}

/**
 * Record a CDP screencast for the duration of `during`.
 *
 * Chrome pushes frames only after each one is acknowledged, so the handler acks
 * every frame; frames that arrive after the stop request are already drained by
 * then and simply stay in the array.
 */
async function record(cdp: CDPSession, during: () => Promise<void>): Promise<CapturedFrame[]> {
  const frames: CapturedFrame[] = [];
  let lastTs = 0;
  const onFrame = (event: ScreencastFramePayload): void => {
    // The timestamp is optional in the protocol typings; keep frame gaps sane
    // even if a browser build omits it.
    const ts = event.metadata.timestamp ?? lastTs + 0.016;
    lastTs = ts;
    frames.push({ data: event.data, ts });
    void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => undefined);
  };

  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', {
    format: 'png',
    maxWidth: 640,
    maxHeight: 360,
    everyNthFrame: 1,
  });

  try {
    await during();
  } finally {
    await cdp.send('Page.stopScreencast');
    cdp.off('Page.screencastFrame', onFrame);
  }

  return frames;
}

/** Persist frames as `NNN.png` plus the real frame delays for the GIF builder. */
async function saveFrames(name: string, frames: readonly CapturedFrame[]): Promise<void> {
  const dir = resolve(FRAME_DIR, name);
  await mkdir(dir, { recursive: true });

  const delays: number[] = [];
  // Screencast frames arrive much faster than 10 fps; keep the measured gap and
  // let the GIF builder decide the final playback rate. Clamping here would
  // silently slow the animation down.
  const averageDelay =
    frames.length > 1
      ? ((frames[frames.length - 1].ts - frames[0].ts) * 1000) / (frames.length - 1)
      : 100;

  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    const next = frames[index + 1];
    const raw = next === undefined ? averageDelay : (next.ts - frame.ts) * 1000;
    delays.push(Math.max(1, Math.round(raw)));
    const file = `${String(index).padStart(3, '0')}.png`;
    await writeFile(resolve(dir, file), Buffer.from(frame.data, 'base64'));
  }

  await writeFile(resolve(dir, 'timing.json'), `${JSON.stringify({ delays }, null, 2)}\n`);
  console.info(`[shots] ${frames.length} frames -> ${dir}`);
}

/** Walk around, dash and shoot so the GIF shows the actual combat loop. */
async function playCombat(page: Page, totalMs: number): Promise<void> {
  const keys = ['d', 'w', 'a', 's', 'd'];
  const slice = Math.round(totalMs / keys.length);

  for (const key of keys) {
    await page.keyboard.down(key);
    await sleep(Math.round(slice * 0.55));
    await press(page, 'Space', 90);
    await sleep(Math.round(slice * 0.45));
    await page.keyboard.up(key);
  }
}

/** End the survival timer so the portal screen opens without 45 s of waiting. */
async function fastForwardRoom(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    if (!scene || !scene.world || !scene.world.room) return;
    scene.world.room.elapsed = scene.world.room.plan.durationSeconds;
  })()`);
}

/** Kill the run through the dev handle so the Echo birth animation plays. */
async function killPlayer(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    if (!scene || !scene.player) return;
    scene.player.alive = false;
    scene.player.entity.hp = 0;
  })()`);
}

/** Room index and kind of the live room, for capture logs. */
async function describeRoom(page: Page): Promise<string> {
  const description = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    const world = scene ? scene.world : null;
    if (!world || !world.room) return 'no room';
    const boss = world.boss === null || world.boss === undefined ? 'no boss' : 'boss';
    return 'room ' + world.room.roomIndex + ' (' + world.room.kind + ', ' + boss + ')';
  })()`);

  return String(description);
}

/** Current boss HP, or null outside a boss arena. */
async function bossHp(page: Page): Promise<number | null> {
  const hp = await page.evaluate(`(() => {
    const game = window.__echoGame;
    const scene = game ? game.scene.getScene('GameScene') : null;
    const boss = scene && scene.world ? scene.world.boss : null;
    return boss && boss.enemy && boss.enemy.entity ? boss.enemy.entity.hp : null;
  })()`);

  return typeof hp === 'number' ? hp : null;
}

/** Boot screen and hub: click through and start the run. */
async function startRun(page: Page): Promise<void> {
  await page.mouse.click(640, 360);
  await waitForScene(page, 'HubScene');
  await sleep(500);
  await press(page, 'Space');
  await waitForScene(page, 'GameScene');
}

/** Win the room instantly, take the first portal and the first card. */
async function advanceRoom(page: Page): Promise<void> {
  await fastForwardRoom(page);
  await waitForPhase(page, 'portal');
  await sleep(300);
  await press(page, '1');
  await waitForPhase(page, 'choice');
  await sleep(300);
  await press(page, '1');
  await waitForPhase(page, 'combat');
  await sleep(500);
}

async function main(): Promise<void> {
  await mkdir(OUTPUT_DIR, { recursive: true });
  await rm(FRAME_DIR, { recursive: true, force: true });
  await mkdir(FRAME_DIR, { recursive: true });

  const server = await createServer({
    server: { port: PORT, strictPort: true, host: '127.0.0.1' },
  });
  await server.listen();

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await context.addInitScript((save: string) => {
    window.localStorage.setItem('echo.save', save);
  }, JSON.stringify(seedSave));

  const page = await context.newPage();
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    const text = message.text();

    if (message.type() === 'error' && !text.includes('/favicon.ico')) {
      errors.push(`console: ${text}`);
    }
  });

  try {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector('#game-root canvas');
    await page.mouse.click(640, 360);
    await waitForScene(page, 'HubScene');
    await sleep(700);
    await logEchoes(page);
    await shoot(page, 'hub.png');

    await press(page, 'Space');
    await waitForScene(page, 'GameScene');

    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.enable');

    // The first room also shows the reward screens: the portal fork and the
    // upgrade cards are the "decision every 40-60 s" part of the loop.
    await fastForwardRoom(page);
    await waitForPhase(page, 'portal');
    await sleep(450);
    await shoot(page, 'portals.png');
    await press(page, '1');
    await waitForPhase(page, 'choice');
    await sleep(600);
    await shoot(page, 'choice.png');
    await press(page, '1');
    await waitForPhase(page, 'combat');
    await sleep(500);

    // Three rooms in, the build has four weapons and the waves are dense: the
    // GIF records a normal fight here, where nothing ends the scene mid-take.
    await advanceRoom(page);
    await warmUp(page, 12_000);
    const combatFrames = await record(cdp, () => playCombat(page, 4500));
    await saveFrames('combat', combatFrames);

    // Then the boss still: a 6 HP crawler and a 600 HP boss with three phases
    // and telegraphed slams tell different stories in one picture.
    await advanceRoom(page);
    await sleep(600);
    console.info(`[shots] capture arena: ${await describeRoom(page)}`);
    await sleep(900);
    console.info(`[shots] boss HP at the still: ${await bossHp(page)}`);
    await shoot(page, 'combat.png');

    // The Echo birth needs a live combat scene, so it runs on a fresh run:
    // die before the boss fight can end and the scene changes underneath.
    await page.reload();
    await page.waitForSelector('#game-root canvas');
    await startRun(page);
    await advanceRoom(page);
    await advanceRoom(page);
    await warmUp(page, 2500);

    const birthFrames = await record(cdp, async () => {
      await killPlayer(page);
      await sleep(4800);
    });
    await saveFrames('echo-birth', birthFrames);
    console.info(`[shots] scene after the death shot: ${await activeScene(page)}`);
  } finally {
    if (errors.length > 0) {
      console.error('[shots] the page reported errors:');

      for (const error of errors) {
        console.error(`  ${error}`);
      }
    }

    await browser.close();
    await server.close();
  }
}

await main();
