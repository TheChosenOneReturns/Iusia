import { expect, test } from './fixtures'
import { cargarUnMes, irALosHaberesPercibidos } from './completarHaberes'

test('con un recibo, la demostración completa los meses del ejemplo de T-240', async ({ page }) => {
  await irALosHaberesPercibidos(page, { alta: '2025-11', liquidacion: '2026-12-31' })
  await cargarUnMes(page, '2026-11', '608182.22')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron 13 haberes, de 11\/2025 a 12\/2026/)).toBeVisible()
  const serie = page.getByRole('region', { name: 'Estado de la serie de cobros' })
  await expect(serie).toContainText('Serie mixta (cobros e importes estimados)')
  await expect(serie).toContainText('Estimados · 13')
  await expect(page.getByText('Estimación por movilidad · desde 11/2026').first()).toBeVisible()
})
