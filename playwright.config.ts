import { defineConfig, devices } from '@playwright/test';

/**
 * 全站功能檢查（npm run e2e）。
 * 每個測試都是全新、空白的瀏覽器，不會碰到真實的帳本資料，也不會登入雲端。
 * 用電腦上已安裝的 Google Chrome，不另外下載瀏覽器。
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  use: {
    baseURL: 'http://localhost:4200',
    channel: 'chrome',
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: '電腦', testIgnore: /mobile\.spec/, use: { viewport: { width: 1280, height: 900 } } },
    { name: '手機', testMatch: /(mobile|app|books|csv-import)\.spec/, use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: {
    command: 'npm start -- --port 4200',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
