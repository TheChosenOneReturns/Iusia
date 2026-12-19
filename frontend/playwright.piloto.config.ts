import { defineConfig, devices } from '@playwright/test'

/**
 * Piloto E1-09 (docs/plan-maestro/piloto-e1-09.md): 20 recorridos ficticios contra FastAPI, con una cuenta de
 * prueba y los casos guardados en el servidor. El backend lo maneja `tests/piloto/servidor.ts`, porque un recorrido
 * lo apaga y lo restaura desde un respaldo. Va de a uno: los tiempos se anotan en el registro.
 */
const channel = process.env.PLAYWRIGHT_CHANNEL
const url = 'http://localhost:5179'

export default defineConfig({
  testDir: './tests/piloto',
  testMatch: '**/*.piloto.ts',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['./tests/piloto/registro.ts']],
  use: { ...devices['Desktop Chrome'], channel, baseURL: url, contextOptions: { reducedMotion: 'reduce' }, screenshot: 'only-on-failure' },
  projects: [{ name: channel ?? 'chromium' }],
  webServer: {
    command: 'npx vite --port 5179 --strictPort',
    env: { IUSIA_API_URL: 'http://localhost:8071', IUSIA_CASOS: 'api' },
    url,
    reuseExistingServer: false,
  },
})
