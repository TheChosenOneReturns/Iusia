import { expect, test } from './fixtures'
import { abrirDocente, compararDocente, liquidarDocente, liquidarEscenarioDelRegimen, moverRegimen, tablaDelRegimen } from './movilidadEspecial'

// T-126 contra Prism: cada pantalla pide el ejemplo docente o el del magistrado (T-124).
test('mueve el haber de un docente con la remuneración del cargo y muestra cómo sale cada mes', async ({ page }) => {
  expect((await moverRegimen(page, 'docente')).status()).toBe(200)
  await expect(tablaDelRegimen(page).getByRole('row', { name: /05\/2026/ })).toContainText('$ 9.046,59')
  await expect(tablaDelRegimen(page).getByRole('row', { name: /08\/2026/ })).toContainText('$ 2.838.809,17')
})

test('un magistrado se mueve sin deducción, y en el teléfono la fila abre su detalle', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  expect((await moverRegimen(page, 'magistrado')).status()).toBe(200)
  await expect(tablaDelRegimen(page).getByRole('columnheader', { name: 'Deducción' })).toHaveCount(0)
  await tablaDelRegimen(page).getByRole('button', { name: 'Ver cómo sale el haber de 08/2026' }).click()
  const detalle = page.getByRole('dialog', { name: '08/2026' })
  await expect(detalle).toContainText('$ 5.544.000,00')
  await expect(detalle).toContainText('$ 4.261.950,00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('liquida a una docente con el 82 % móvil del cargo', async ({ page }) => {
  expect((await liquidarDocente(page)).status()).toBe(200)
  await expect(tablaDelRegimen(page).getByRole('row', { name: /07\/2025/ })).toContainText('$ 393.400,00')
  await expect(tablaDelRegimen(page).getByRole('row', { name: /06\/2025/ })).toHaveCount(0)
})

test('compara la movilidad del régimen y pasa el escenario a Liquidación', async ({ page }) => {
  await abrirDocente(page)
  expect((await compararDocente(page)).status()).toBe(200)
  await expect(page.getByRole('region', { name: 'El escenario que más paga' })).toContainText('Movilidad del régimen especial')
  await liquidarEscenarioDelRegimen(page)
})
