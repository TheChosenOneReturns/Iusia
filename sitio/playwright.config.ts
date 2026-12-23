import { defineConfig, devices } from '@playwright/test'

/** Prueban el sitio ya construido: primero `npm run build`. `SITIO_PUERTO` sirve si el 4321 está ocupado. */
const puerto = Number(process.env.SITIO_PUERTO ?? 4321)
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: `http://localhost:${puerto}`, trace: 'retain-on-failure', channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: `npm run preview -- --port ${puerto}`, url: `http://localhost:${puerto}`, reuseExistingServer: false },
})
