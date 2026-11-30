import { expect, test } from '@playwright/test';
import { collectErrors, press, readGame, readSave, startRun } from './support';

/**
 * Smoke test: the page boots, the hub accepts input and a real run survives
 * 30 seconds of keyboard play without a console error or an exception.
 *
 * The run is driven through the actual key bindings (move, dash, ability); the
 * player may still die, which is a valid outcome as long as the run-end screen
 * and its save happen through the normal path.
 */
test('boot → hub → 30 seconds of keyboard play', async ({ page }) => {
  test.setTimeout(120_000);

  const errors = collectErrors(page);

  await startRun(page);

  const start = await readGame(page);

  expect(start.scene).toBe('GameScene');
  expect(start.alive).toBe(true);
  expect(start.roomIndex).toBe(0);
  expect(start.simTime).toBeLessThan(5);

  // The first wave spawns a moment after the room starts.
  await expect
    .poll(async () => (await readGame(page)).enemies, {
      timeout: 10_000,
      intervals: [100, 250, 500],
    })
    .toBeGreaterThan(0);

  await page.screenshot({ path: 'test-results/smoke-room-1.png' });

  const deadline = Date.now() + 30_000;

  while (Date.now() < deadline) {
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyD');
    await press(page, 'Space');
    await press(page, 'KeyQ');
    await page.waitForTimeout(600);
  }

  const end = await readGame(page);

  if (end.scene === 'GameScene') {
    expect(end.alive).toBe(true);
    expect(end.simTime).toBeGreaterThanOrEqual(20);
  } else {
    expect(end.scene).toBe('RunEndScene');

    const save = await readSave(page);

    expect(save?.runs ?? 0).toBeGreaterThanOrEqual(1);
  }

  await page.screenshot({ path: 'test-results/smoke-after-30s.png' });
  expect(errors, errors.join('\n')).toEqual([]);
});
