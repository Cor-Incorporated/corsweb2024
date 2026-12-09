import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4322';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './e2e',
  // reveal-motion.spec.ts（スクロールで出る動き。窓から外れても出たまま・印刷で全部出る）は、2026-12-09 にここへ足した。
  // それまでは、どの workflow でも流れていなかった。3 回流して 31 本とも通り、1 回 4.2〜4.8 分。
  testMatch: /visual-text\.spec\.ts|visual-layout-lp\.spec\.ts|reveal-motion\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/visual-text', open: 'never' }],
    ['json', { outputFile: 'test-results/visual-text/playwright.json' }],
  ],
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    {
      name: 'chromium-text',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'npm run preview:ci',
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
