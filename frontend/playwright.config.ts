import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PLAYWRIGHT_CHANNEL
const port = Number(process.env.PLAYWRIGHT_PORT || 5173)

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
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
      command: port === 5173 ? 'npm run dev' : `npx vite --port ${port} --strictPort`,
      env: { IUSIA_API_URL: 'http://localhost:4010', IUSIA_CASOS: 'mock' },
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI && !process.env.PLAYWRIGHT_PORT,
    },
  ],
})
