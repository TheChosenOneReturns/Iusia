import { test } from './fixtures'
import { compararConAnses, revisarLaComparacion } from './conciliacion'

// T-192 contra Prism: el detalle del beneficio de ANSES contra el caso.
test('compara el detalle del beneficio con el caso y avisa cuando queda viejo', async ({ page }) => {
  await compararConAnses(page)
  await revisarLaComparacion(page)
})
