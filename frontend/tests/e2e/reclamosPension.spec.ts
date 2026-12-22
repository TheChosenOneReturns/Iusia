import { test } from './fixtures'
import { pensionConDosTrabajos } from './reclamosPension'

test('la pensión de quien tenía dos empleos y era autónomo muestra el reclamo de «Lohle», en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await pensionConDosTrabajos(page)
})
