import { defineConfig } from '@playwright/test'
import piloto from './playwright.piloto.config'

/** Clientes y casos con una cuenta y una base reales (T-201). Usa el servidor propio del piloto, no su registro. */
export default defineConfig({
  ...piloto,
  testMatch: '**/*.clientes.ts',
  reporter: 'list',
  use: { ...piloto.use, actionTimeout: 10_000 },
})
