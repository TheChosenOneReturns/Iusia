import { defineConfig, devices } from '@playwright/test'

/**
 * Iusia como se publica (docs/guia-despliegue.md): el frontend construido y la API en un mismo dominio con https, con
 * las cabeceras de despliegue/Caddyfile. No levanta nada: el servidor ya tiene que estar andando, con el correo en el
 * registro. `IUSIA_REGISTRO` es el comando que lo muestra, para seguir los enlaces.
 */
const channel = process.env.PLAYWRIGHT_CHANNEL

export default defineConfig({
  testDir: './tests/publicado',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel,
    baseURL: process.env.IUSIA_URL ?? 'https://localhost',
    ignoreHTTPSErrors: true,
    actionTimeout: 10_000,
    contextOptions: { reducedMotion: 'reduce' },
    screenshot: 'only-on-failure',
  },
  projects: [{ name: channel ?? 'chromium' }],
})
