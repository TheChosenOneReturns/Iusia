import { expect, test } from './fixtures'
import {
  calculateDeduction, calculateMagistrate, calculateSimultaneity, calculateTitle,
  expectDeduction, expectMagistrate, expectSimultaneity, expectTitle,
} from './regimenesEspeciales'
import deductionResult from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.resultado.json' with { type: 'json' }
import titleResult from '../../../contracts/ejemplos/haber-inicial-docente-titulo.resultado.json' with { type: 'json' }
import magistrateResult from '../../../contracts/ejemplos/haber-inicial-magistrado.resultado.json' with { type: 'json' }
import simultaneityResult from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.resultado.json' with { type: 'json' }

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
