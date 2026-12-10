import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4322';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './e2e',
  // 2026-12-09 に、次の 2 つをここへ足した。それまでは、どの workflow でも流れていなかった。
  // - reveal-motion.spec.ts（スクロールで出る動き。窓から外れても出たまま・印刷で全部出る）: 手元は 33 本。CI（CI=true）は
  //   「戻り方」を 24 本から 3 本に絞り、12 本。実 runner での延びは、全部流すと約 230 秒、絞ると約 55〜70 秒（足す前の audit の step は約 288 秒）。
  // - lb-nb.spec.ts（約＋数字・「？」の手前を折らない。幅 1440・768・375 と、幅 320・文字 200%）: 16 本、手元で約 7.5 秒。
  testMatch: /visual-text\.spec\.ts|visual-layout-lp\.spec\.ts|reveal-motion\.spec\.ts|lb-nb\.spec\.ts/,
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
