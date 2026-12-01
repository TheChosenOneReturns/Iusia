import { defineConfig } from '@playwright/test'
import config from './playwright.config'

export default defineConfig({
  ...config,
  testMatch: '**/*.integration.ts',
  webServer: {
    command: 'npm run dev',
    env: { IUSIA_API_URL: 'http://localhost:8000' },
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
})
