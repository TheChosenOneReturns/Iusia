import { test } from './fixtures'
import { pensionConDosTrabajos } from './reclamosPension'

test('la pensión de quien tenía dos empleos y era autónomo, contra FastAPI', async ({ page }) => {
  await pensionConDosTrabajos(page)
})
