import { expect, test } from '@playwright/test';
import {
  activeScene,
  collectErrors,
  press,
  readFps,
  readGame,
  readSave,
  startRun,
} from './support';

/**
 * Soak test: the balance bot plays continuously for ten minutes of real time at
 * 4x simulation speed, restarting through the normal run-end → hub → run loop.
 *
 * This is the long-running cousin of the smoke test: it looks for memory or
 * context leaks, a stuck scene or a console error that only appears after many
 * rooms and several runs. `SOAK_MS` shortens it for a local check; the default
 * (and the committed contract) is ten minutes.
 */
const soakMs = Number(process.env.SOAK_MS ?? 600_000);

test('bot soak keeps the game running', async ({ page }) => {
  test.setTimeout(soakMs + 180_000);

  const errors = collectErrors(page);
  const startedAt = Date.now();

  await startRun(page, '?speed=4&bot=1');

  let runsFinished = 0;
  let maxRoom = 0;
  let samples = 0;
  let stagingSince: number | null = null;

  while (Date.now() - startedAt < soakMs) {
    const scene = await activeScene(page);

    if (scene === 'GameScene') {
      const snapshot = await readGame(page);

      maxRoom = Math.max(maxRoom, snapshot.roomIndex);
      samples += 1;
      stagingSince = null;
      await page.waitForTimeout(1000);
      continue;
    }

    if (scene === 'RunEndScene') {
      runsFinished += 1;
      await press(page, 'Space');
      await page.waitForTimeout(600);
      continue;
    }

    if (scene === 'HubScene') {
      await press(page, 'Space');
      await page.waitForTimeout(600);
      continue;
    }

    if (scene === 'StagingScene') {
      const now = Date.now();

      stagingSince ??= now;

      if (now - stagingSince > 5000) {
        // A victory leaves the safe room without a next biome, so its continue
        // key is absent. Abandon back to the hub to keep the soak running.
        await press(page, 'KeyR');
        stagingSince = null;
      }

      await page.waitForTimeout(1000);
      continue;
    }

    // Boot, or a scene the loop does not know yet: give it a moment.
    await page.waitForTimeout(500);
  }

  const fps = await readFps(page);
  const finalScene = await activeScene(page);
  const save = await readSave(page);

  console.info(
    `[soak] scene=${finalScene} runs=${runsFinished} maxRoom=${maxRoom} samples=${samples} ` +
      `fps=${fps.toFixed(1)} saveRuns=${save?.runs ?? 'none'} echoes=${save?.echoes.length ?? 0}`,
  );

  await page.screenshot({ path: 'test-results/soak-final.png' });

  expect(errors, errors.join('\n')).toEqual([]);
  expect(samples).toBeGreaterThan(0);
  // Either the bot finished a run or it cleared room 1; a frozen loop is a fail.
  expect(runsFinished + maxRoom).toBeGreaterThan(0);
  expect(save).not.toBeNull();
  expect(save?.schemaVersion).toBe(9);
  expect(save?.echoes.length ?? 0).toBeLessThanOrEqual(3);
});
