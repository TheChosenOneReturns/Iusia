import { expect, test } from './fixtures'
import {
  calculateBonus, calculateCompensation, calculateDeduction, calculateDifferential, calculateGeneral, calculateMagistrate, calculateProration, calculateSimultaneity, calculateTitle,
  expectBonus, expectCompensation, expectDeduction, expectDifferential, expectGeneral, expectMagistrate,
  expectTempus, expectProration, expectSimultaneity, expectTitle, specialExamples,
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

test('un docente sin otros servicios compensa con la edad el año que le falta (T-186)', async ({ page }) => {
  const response = await calculateCompensation(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_compensacion')
  await expectCompensation(page)
})

test('el magistrado sin los años en el cargo cobra el suplemento a prorrata tempore (T-183)', async ({ page }) => {
  const response = await calculateMagistrate(page, specialExamples.tempus)
  expect(response.request().headers().prefer).toBe('example=magistrado_prorrata_tempore')
  await expectTempus(page)
})

test('la simultaneidad universitaria desglosa el adicional, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateSimultaneity(page)
  expect(response.request().headers().prefer).toBe('example=universitaria_simultanea')
  await expectSimultaneity(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

// T-132: el prorrateo docente y la bonificación de 4 por 3 (ejemplos de T-130).
test('15 años docentes se prorratean con los servicios comunes, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateProration(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_prorrateo')
  await expectProration(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('los años en educación especial cuentan 4 por cada 3', async ({ page }) => {
  const response = await calculateBonus(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_bonificacion')
  await expectBonus(page)
})

// T-165: sin los años docentes, el veredicto dice que por el régimen general sí cumple.
test('sin los años docentes ofrece el régimen general, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const response = await calculateGeneral(page)
  expect(response.request().headers().prefer).toBe('example=docente_por_el_regimen_general')
  await expectGeneral(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

// T-168: docente con servicios diferenciales, desde un teléfono.
test('12 años docentes, 10 en una mina y 8 comunes se prorratean entre los tres', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateDifferential(page)
  expect(response.request().headers().prefer).toBe('example=docente_con_diferenciales')
  await expectDifferential(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
