import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/**
 * Cómo se ve cada pantalla, comparada con su captura anterior (`npm run test:visual`). Las capturas quedan en esta PC, sin
 * versionar: la letra se dibuja distinto en cada sistema. Antes de tocar un estilo, `npm run test:visual -- --update-snapshots`;
 * después, `npm run test:visual` marca lo que cambió, con la diferencia en `test-results/`.
 */
export default defineConfig(base, {
  testDir: './tests/visual',
  testMatch: '*.visual.ts',
  // Cada PC tiene las suyas; más de cuatro a la vez agotan la memoria y dan falsos vencidos.
  workers: 4,
  retries: 0,
  timeout: 60_000,
  snapshotPathTemplate: '{testDir}/capturas/{projectName}-{platform}/{arg}{ext}',
  // Contado en puntos y no en porcentaje: en una captura larga, un porcentaje deja pasar un botón entero.
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 40 } },
})
