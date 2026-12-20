import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// Las pruebas usan el repositorio HTTP del navegador con respuestas locales de contrato.
// El sitio y la API comparten origen. Playwright intercepta /v1 antes del proxy.
const port = 5336
const url = `http://localhost:${port}`
export default defineConfig({
  ...base,
  testMatch: ['**/historia.privacidad.ts', '**/lector.documentos.ts'],
  // El OCR ocupa un procesador entero: con varias lecturas a la vez, las esperas se cumplen antes que el trabajo.
  workers: 2,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: { ...base.use, baseURL: url, serviceWorkers: 'block' },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    env: { IUSIA_API_URL: url, IUSIA_CASOS: 'api' },
    url,
    reuseExistingServer: false,
  },
})
