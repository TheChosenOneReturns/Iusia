import { abrirEjemplo } from './abrirEjemplo'
import { expect, test } from './fixtures'

// T-72 contra Prism: del haber inicial al comparativo y, con un escenario, a Liquidación sin tipear montos.
// Prism devuelve siempre el ejemplo dorado del contrato (contracts/ejemplos/comparativo.resultado.json).
test('compara los escenarios del caso y liquida el que más paga', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()

  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Comparar escenarios' })).toBeVisible()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('11/2026')

  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/comparativo') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  // Sin fechas ni haberes cobrados, solo viaja el caso: la API propone los escenarios.
  expect(Object.keys((await pedido).postDataJSON())).toEqual(['haber_inicial'])

  await expect(page.getByText(/Tu caso tiene alta en 11\/2026/)).toContainText('ejemplo con alta en 09/2015')
  const veredicto = page.getByRole('region', { name: 'El escenario que más paga' })
  await expect(veredicto).toContainText('ISBIC y Ley 27.426 en 2020')
  const tabla = page.getByRole('table', { name: 'Escenarios' })
  await expect(tabla.getByRole('row')).toHaveCount(5)
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 en 2020/ })).toContainText('$ 4.713.524,48')
  await expect(page.getByText('No se comparan')).toBeVisible()

  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('ISBIC y Ley 27.426 en 2020', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByText(/Usamos el escenario del comparativo/)).toBeVisible()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('7854.64')
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue('2015-09')
  await expect(page.getByLabel(/^Fecha del reclamo administrativo/)).toHaveValue('2026-03-31')
  await expect(page.getByLabel(/^Fecha de liquidación/)).toHaveValue('2026-11-30')
})

test('al cambiar una fecha conserva el aviso al imprimir y retira los pases a Liquidación', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('table', { name: 'Escenarios' })).toBeVisible()
  await page.locator('#comparativo-liquidacion').fill('2026-11-30')
  const aviso = page.getByRole('status').filter({ hasText: /Cambiaron las fechas de la comparación/ })
  await expect(aviso).toBeVisible()
  await expect(page.getByRole('link', { name: /Liquidar este escenario/, includeHidden: true })).toHaveCount(0)
  await page.emulateMedia({ media: 'print' })
  await expect(aviso).toBeVisible()
})
