import { expect, test } from '@playwright/test';
import {
  collectErrors,
  forceDeath,
  press,
  readGame,
  readHub,
  readSave,
  startRun,
  waitForScene,
} from './support';

/**
 * Save test: a death must write the Echo (and the run count) to storage, the
 * hub must pick it up, and a page reload must still see it.
 *
 * Death is forced through the dev handle instead of waiting for a real one:
 * the point of the test is the run-end → save → reload path, not the combat
 * damage that got there.
 */
test('death → Echo is saved → reload keeps it', async ({ page }) => {
  test.setTimeout(120_000);

  const errors = collectErrors(page);

  await startRun(page);

  const launched = await readSave(page);

  expect(launched?.echoes ?? []).toHaveLength(0);
  expect(launched?.runs ?? 0).toBe(0);

  await forceDeath(page);
  await waitForScene(page, 'RunEndScene');

  const saved = await readSave(page);

  expect(saved).not.toBeNull();

  if (saved === null) {
    throw new Error('the run-end screen did not write a save');
  }

  expect(saved.schemaVersion).toBe(9);
  expect(saved.echoes).toHaveLength(1);
  expect(saved.echoes[0].name.length).toBeGreaterThan(0);
  expect(saved.echoes[0].createdAt).toBeGreaterThan(0);
  expect(saved.runs).toBe(1);

  await page.screenshot({ path: 'test-results/save-run-end.png' });

  await press(page, 'Space');
  await waitForScene(page, 'HubScene');

  const hub = await readHub(page);

  expect(hub.echoes).toBe(1);

  // The first run launched with the default "no Echo" pick, so the hub still
  // remembers that. Choose the stored Echo in slot 1 before launching again.
  await press(page, 'Digit1');

  const selected = await readHub(page);

  expect(selected.echoIndex).toBe(0);

  await page.screenshot({ path: 'test-results/save-hub.png' });

  await press(page, 'Space');
  await waitForScene(page, 'GameScene');

  const withEcho = await readGame(page);

  expect(withEcho.hasEcho).toBe(true);

  await page.reload();
  await page.waitForSelector('#game-root canvas');
  await page.mouse.click(640, 360);
  await waitForScene(page, 'HubScene');
  await page.waitForTimeout(250);

  const reloaded = await readHub(page);

  expect(reloaded.echoes).toBe(1);
  expect(reloaded.echoIndex).toBe(0);

  const stored = await readSave(page);

  expect(stored?.echoes).toHaveLength(1);
  expect(stored?.runs).toBe(1);
  expect(errors, errors.join('\n')).toEqual([]);
});
