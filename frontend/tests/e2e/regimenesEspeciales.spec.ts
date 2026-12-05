import { expect, test } from './fixtures'
import {
  calculateDeduction, calculateMagistrate, calculateSimultaneity, calculateTitle,
  expectDeduction, expectMagistrate, expectSimultaneity, expectTitle,
} from './regimenesEspeciales'

// T-56 (#176) contra Prism: cada modalidad pide su ejemplo del contrato.
test('docente con dos cargos al cese paga la deducción del art. 9 ap. 2', async ({ page }) => {
  const response = await calculateDeduction(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_deduccion')
  await expectDeduction(page)
})

test('el título de ejecución excluye la deducción', async ({ page }) => {
  const response = await calculateTitle(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_titulo')
  await expectTitle(page)
})

test('magistratura por cargos muestra el límite del cargo', async ({ page }) => {
  const response = await calculateMagistrate(page)
  expect(response.request().headers().prefer).toBe('example=magistrado_por_cargos')
  await expectMagistrate(page)
})

test('la simultaneidad universitaria desglosa el adicional, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateSimultaneity(page)
  expect(response.request().headers().prefer).toBe('example=universitaria_simultanea')
  await expectSimultaneity(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
