import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  testMatch: 'p22-documents.spec.ts',
  workers: 1,
  reporter: [['list']],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 3022',
    url: 'http://127.0.0.1:3022',
    reuseExistingServer: false,
    env: {
      ...process.env,
      VITE_APP_BACKEND_URL: 'http://localhost:5052',
      VITE_API_BASE_URL: 'http://localhost:5052',
      VITE_AUTH_MODE: 'cookie',
      VITE_USE_CLOUD_RUN: 'false',
      VITE_FIREBASE_API_KEY: 'fictional-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'example.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'example',
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'fictional-key',
    },
  },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:3022',
    screenshot: 'only-on-failure',
  },
});
