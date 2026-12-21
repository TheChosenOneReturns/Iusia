import { expect, test } from './fixtures'
import {
  calculateBonus, calculateCompensation, calculateDeduction, calculateDifferential, calculateGeneral, calculateMagistrate, calculateProration, calculateSimultaneity, calculateTitle,
  expectBonus, expectCompensation, expectDeduction, expectDifferential, expectGeneral, expectMagistrate,
  expectTempus, expectProration, expectSimultaneity, expectTitle, specialExamples,
} from './regimenesEspeciales'
import deductionResult from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.resultado.json' with { type: 'json' }
import titleResult from '../../../contracts/ejemplos/haber-inicial-docente-titulo.resultado.json' with { type: 'json' }
import magistrateResult from '../../../contracts/ejemplos/haber-inicial-magistrado.resultado.json' with { type: 'json' }
import compensationResult from '../../../contracts/ejemplos/haber-inicial-docente-compensacion.resultado.json' with { type: 'json' }
import tempusResult from '../../../contracts/ejemplos/haber-inicial-magistrado-prorrata.resultado.json' with { type: 'json' }
import simultaneityResult from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.resultado.json' with { type: 'json' }
import prorationResult from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.resultado.json' with { type: 'json' }
import generalResult from '../../../contracts/ejemplos/haber-inicial-docente-general.resultado.json' with { type: 'json' }
import differentialResult from '../../../contracts/ejemplos/haber-inicial-docente-diferencial.resultado.json' with { type: 'json' }
import bonusResult from '../../../contracts/ejemplos/haber-inicial-docente-bonificacion.resultado.json' with { type: 'json' }

// T-56 (#176) contra FastAPI: el backend devuelve exactos los ejemplos de T-50.
test('docente con dos cargos al cese paga la deducción del art. 9 ap. 2', async ({ page }) => {
  const response = await calculateDeduction(page)
  expect(await response.json()).toEqual(deductionResult.value)
  await expectDeduction(page)
})

test('el título de ejecución excluye la deducción', async ({ page }) => {
  const response = await calculateTitle(page)
  expect(await response.json()).toEqual(titleResult.value)
  await expectTitle(page)
})

test('magistratura por cargos muestra el límite del cargo', async ({ page }) => {
  const response = await calculateMagistrate(page)
  expect(await response.json()).toEqual(magistrateResult.value)
  await expectMagistrate(page)
})

test('un docente sin otros servicios compensa con la edad el año que le falta (T-186)', async ({ page }) => {
  const response = await calculateCompensation(page)
  expect(await response.json()).toEqual(compensationResult.value)
  await expectCompensation(page)
})

test('el magistrado sin los años en el cargo cobra el suplemento a prorrata tempore (T-183)', async ({ page }) => {
  const response = await calculateMagistrate(page, specialExamples.tempus)
  expect(await response.json()).toEqual(tempusResult.value)
  await expectTempus(page)
})

test('la simultaneidad universitaria da el mismo resultado sin el último cese', async ({ page }) => {
  const response = await calculateSimultaneity(page)
  expect(await response.json()).toEqual(simultaneityResult.value)
  await expectSimultaneity(page)
})

// T-132: el backend devuelve exactos los ejemplos de T-130.
test('15 años docentes se prorratean con los servicios comunes', async ({ page }) => {
  const response = await calculateProration(page)
  expect(await response.json()).toEqual(prorationResult.value)
  await expectProration(page)
})

test('los años en educación especial cuentan 4 por cada 3', async ({ page }) => {
  const response = await calculateBonus(page)
  expect(await response.json()).toEqual(bonusResult.value)
  await expectBonus(page)
})

// T-165: del «no cumple» del régimen docente al cálculo completo por el general, sin volver a cargar nada.
test('sin los años docentes recalcula el caso por el régimen general', async ({ page }) => {
  const response = await calculateGeneral(page)
  expect(await response.json()).toEqual(generalResult.value)
  await expectGeneral(page)

  const [recalculado] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/v1/haber-inicial')),
    page.getByRole('region', { name: 'Haber inicial bruto informado' }).getByRole('button', { name: 'Calcular por el régimen general' }).click(),
  ])
  expect(recalculado.request().postDataJSON()).not.toHaveProperty('regimen')
  const verdict = page.getByRole('region', { name: 'Haber inicial bruto informado' })
  await expect(verdict).toContainText('$ 905.182,22')
  await expect(verdict).not.toContainText('No cumple los requisitos')

  await page.getByRole('link', { name: 'Carga del caso' }).first().click()
  await page.getByRole('button', { name: /Datos del caso/ }).first().click()
  await expect(page.getByText('Régimen general').first()).toBeVisible()
})

// T-168: el backend devuelve exacto el ejemplo de T-166.
test('12 años docentes, 10 en una mina y 8 comunes se prorratean entre los tres', async ({ page }) => {
  const response = await calculateDifferential(page)
  expect(await response.json()).toEqual(differentialResult.value)
  await expectDifferential(page)
})
