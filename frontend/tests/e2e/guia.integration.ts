import { test } from './fixtures'
import { recorrerElPrimerCaso, recorrerLaPantalla } from './guia'

test('la guía recorre un caso de ejemplo con el cálculo del motor', async ({ page }) => {
  test.slow()
  await recorrerElPrimerCaso(page)
})

for (const ruta of ['/encuadre', '/comparativo', '/conciliacion']) {
  test(`la guía de ${ruta} parte del caso de ejemplo`, async ({ page }) => {
    await recorrerLaPantalla(page, ruta)
  })
}
