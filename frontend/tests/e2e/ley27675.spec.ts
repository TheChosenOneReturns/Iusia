import { expect, test } from './fixtures'
import { calculateLaw, expectLaw, lawExamples } from './ley27675'

// T-135 (#381) contra Prism: cada caso pide su ejemplo del contrato.
test('la jubilación de la Ley 27.675 se carga con las dos fechas, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateLaw(page, lawExamples.plain)
  expect(response.request().headers().prefer).toBe('example=jubilacion_ley_27675')
  await expectLaw(page, '599.182,22', '22 años; se exigen 20')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('los años por hijos completan los 20 de la Ley 27.675, con su aviso', async ({ page }) => {
  const response = await calculateLaw(page, lawExamples.children)
  expect(response.request().headers().prefer).toBe('example=jubilacion_ley_27675_con_hijos')
  await expectLaw(page, '527.182,22', '18 años + 2 por hijos; se exigen 20')
  await expect(page.getByText(/confirmalo antes de iniciar el trámite/)).toBeVisible()
})

test('con un régimen especial suma el suplemento del régimen (T-178)', async ({ page }) => {
  const response = await calculateLaw(page, lawExamples.teacher)
  expect(response.request().headers().prefer).toBe('example=jubilacion_ley_27675_docente')
  await expectLaw(page, '1.312.000,00', '12 años al 31/10/2026')
  await expect(page.getByRole('region', { name: 'Requisitos', exact: true })).toContainText('Servicios docentes')
})
