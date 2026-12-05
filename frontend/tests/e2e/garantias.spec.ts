import { expect, test } from './fixtures'
import haberResult from '../../../contracts/ejemplos/haber-inicial-otra-prestacion.resultado.json' with { type: 'json' }
import retiroResult from '../../../contracts/ejemplos/retiro-invalidez-bono.resultado.json' with { type: 'json' }
import pensionResult from '../../../contracts/ejemplos/pension-bono.resultado.json' with { type: 'json' }
import {
  calculateInitialWithOtherBenefit, calculatePensionWithBonus, calculateRetiroWithOtherBenefit,
  expectInitialGuarantees, expectPensionGuarantees, expectRetiroGuarantees,
} from './garantias'

// T-53 (#173): concurrencia de haberes y garantías contra los ejemplos de Prism (T-44).

test('el haber inicial con otra prestación muestra el haber considerado del bono', async ({ page }) => {
  const response = await calculateInitialWithOtherBenefit(page)
  expect(response.request().headers().prefer).toBe('example=con_otra_prestacion')
  expect(await response.json()).toEqual(haberResult.value)
  await expectInitialGuarantees(page)
})

test('el retiro con otra prestación manda el monto en la raíz y muestra el bono en cero', async ({ page }) => {
  const response = await calculateRetiroWithOtherBenefit(page)
  expect(response.request().headers().prefer).toBe('example=con_otra_prestacion')
  expect(await response.json()).toEqual(retiroResult.value)
  await expectRetiroGuarantees(page)
})

test('la pensión con bono pide accedio_sin_moratoria solo al jubilado y muestra el reparto', async ({ page }) => {
  const response = await calculatePensionWithBonus(page)
  expect(response.request().headers().prefer).toBe('example=con_bono')
  expect(await response.json()).toEqual(pensionResult.value)
  await expectPensionGuarantees(page)
})
