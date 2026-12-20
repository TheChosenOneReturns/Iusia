import { test } from './fixtures'
import { dependenciaYAutonomo } from './serviciosSimultaneos'

test('dependencia y autónomo a la vez: la fórmula del anexo, el excedente y el reclamo, en un teléfono', async ({ page }) => {
  await dependenciaYAutonomo(page)
})
