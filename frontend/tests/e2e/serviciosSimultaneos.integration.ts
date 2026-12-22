import { test } from './fixtures'
import { dependenciaYAutonomo } from './serviciosSimultaneos'

test('dependencia y autónomo a la vez, contra FastAPI', async ({ page }) => {
  await dependenciaYAutonomo(page)
})
