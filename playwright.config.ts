import { defineConfig, devices } from '@playwright/test';

/**
 * Browser end-to-end tests (task 5.6).
 *
 * Only Chromium is installed: it is the renderer the game is verified on, and a
 * second browser would double the 10-minute soak. The web server is always
 * started fresh so a stale `npm run dev` cannot make a test pass on old code.
 */
const port = 5173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    launchOptions: {
      // The boot screen already unlocks audio with a real click; this keeps the
      // mixer running in headless Chromium where no output device exists.
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm.cmd run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
