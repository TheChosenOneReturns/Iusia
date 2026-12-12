import { defineConfig, devices } from '@playwright/test'

/**
 * Las pruebas del sitio público (frontend/sitio/), contra el sitio ya construido: `npm run sitio:build` primero, con
 * las direcciones de la prueba (ver el job `sitio` de frontend-ci.yml):
 *   PUBLIC_URL_SITIO=http://localhost:4321 PUBLIC_URL_APP=http://localhost:5173 PUBLIC_URL_API=http://localhost:4010
 * La franja de los datos pide /v1/salud al mock de Prism.
 */
const channel = process.env.PLAYWRIGHT_CHANNEL

export default defineConfig({
  testDir: './tests/sitio',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4321',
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
      command: 'npm run sitio:preview',
      url: 'http://localhost:4321/',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
