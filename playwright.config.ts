import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: 'http://127.0.0.1:5174', browserName: 'chromium', channel: 'msedge' },
  webServer: {
    command: 'node tests/serve-browser.mjs',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    timeout: 30000,
  },
  reporter: 'list',
});
