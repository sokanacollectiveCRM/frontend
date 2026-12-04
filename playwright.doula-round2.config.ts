import { defineConfig, devices } from '@playwright/test';

process.env.ROUND2_PLAYWRIGHT_PREVIEW = 'true';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'doula-round2-preview.spec.ts',
  workers: 1,
  reporter: 'list',
  outputDir: 'e2e/test-results/doula-round2-preview',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:3001',
    video: 'on',
    channel: process.env.ROUND2_PLAYWRIGHT_CHANNEL || undefined,
  },
});
