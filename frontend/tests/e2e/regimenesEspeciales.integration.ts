import { expect, test } from './fixtures'
import {
  calculateBonus, calculateDeduction, calculateMagistrate, calculateProration, calculateSimultaneity, calculateTitle,
  expectBonus, expectDeduction, expectMagistrate, expectProration, expectSimultaneity, expectTitle,
} from './regimenesEspeciales'
import deductionResult from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.resultado.json' with { type: 'json' }
import titleResult from '../../../contracts/ejemplos/haber-inicial-docente-titulo.resultado.json' with { type: 'json' }
import magistrateResult from '../../../contracts/ejemplos/haber-inicial-magistrado.resultado.json' with { type: 'json' }
import simultaneityResult from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.resultado.json' with { type: 'json' }
import prorationResult from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.resultado.json' with { type: 'json' }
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
