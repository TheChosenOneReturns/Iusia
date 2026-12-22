import { defineConfig } from '@playwright/test'
import config from './playwright.config'
import { BACKEND, python } from './tests/piloto/servidor'

/**
 * La interfaz con las cuentas de demostración y los cálculos de FastAPI. Como esas cuentas no existen en el servidor,
 * el backend va con los cálculos abiertos (T-226). Si ya hay uno en el 8000, tiene que haber arrancado así.
 */
export default defineConfig({
  ...config,
  testMatch: '**/*.integration.ts',
  webServer: [
    {
      command: `"${python}" -m uvicorn api.main:app --port 8000`,
      cwd: BACKEND,
      env: { IUSIA_CALCULOS_SIN_CUENTA: '1' },
      url: 'http://localhost:8000/v1/salud',
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev',
      env: { IUSIA_API_URL: 'http://localhost:8000' },
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
