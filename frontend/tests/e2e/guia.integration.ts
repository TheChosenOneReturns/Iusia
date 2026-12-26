import { expect, test } from './fixtures'
import { queFuncionan, recorrerElPrimerCaso, recorrerLaPantalla, verFuncionando } from './guia'

// Con las fichas, como lo ve quien entra por primera vez.
test.use({ todoJunto: false })

test('la guía recorre un caso de ejemplo con el cálculo del motor', async ({ page }) => {
  test.slow()
  // Con 25 años de aportes el motor lo dice, y al seguir el ejemplo vuelve a quedar como estaba.
  await recorrerElPrimerCaso(page, async () => {
    await expect(page.locator('#haber-veredicto')).toContainText('No cumple los requisitos')
    await expect(page.locator('#haber-veredicto')).toContainText('$ 953.182,22')
  })
})

for (const ruta of queFuncionan) {
  test(`${ruta} se ve funcionando con el motor`, async ({ page }) => {
    test.slow()
    await verFuncionando(page, ruta)
  })
}

for (const ruta of ['/encuadre', '/comparativo', '/conciliacion']) {
  test(`la guía de ${ruta} parte del caso de ejemplo`, async ({ page }) => {
    await recorrerLaPantalla(page, ruta)
  })
}
