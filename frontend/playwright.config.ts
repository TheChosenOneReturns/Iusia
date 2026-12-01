import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PLAYWRIGHT_CHANNEL

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: channel ?? 'chromium',
      use: { ...devices['Desktop Chrome'], channel },
    },
  ],
  webServer: [
    {
      command: 'npm run mock:api',
      url: 'http://localhost:4010/v1/salud',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev',
      env: { IUSIA_API_URL: 'http://localhost:4010' },
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
