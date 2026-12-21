import resultado from '../../../contracts/ejemplos/conciliacion.resultado.json' with { type: 'json' }
import { expect, test } from './fixtures'
import { compararConAnses, revisarLaComparacion } from './conciliacion'

// T-192 contra FastAPI: desde la pantalla sale exacto el ejemplo de T-190.
test('la comparación con ANSES da el ejemplo del contrato', async ({ page }) => {
  const respuesta = await compararConAnses(page)
  // La versión de los datos cambia con cada mes que se carga.
  const { version_datos: version, ...recibido } = await respuesta.json()
  const { version_datos: _, ...esperado } = resultado.value
  void _
  expect(version).toMatch(/^\d{4}-\d{2}$/)
  expect(recibido).toEqual(esperado)
  await revisarLaComparacion(page)
})
