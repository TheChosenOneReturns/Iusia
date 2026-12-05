import { expect, test } from './fixtures'
import haberResult from '../../../contracts/ejemplos/haber-inicial-otra-prestacion.resultado.json' with { type: 'json' }
import retiroResult from '../../../contracts/ejemplos/retiro-invalidez-bono.resultado.json' with { type: 'json' }
import pensionResult from '../../../contracts/ejemplos/pension-bono.resultado.json' with { type: 'json' }
import {
  calculateInitialWithOtherBenefit, calculatePensionWithBonus, calculateRetiroWithOtherBenefit,
  expectInitialGuarantees, expectPensionGuarantees, expectRetiroGuarantees,
} from './garantias'

// T-53 (#173): los mismos recorridos contra FastAPI, que reproduce los dorados de T-44 y T-45.

test('el haber inicial con otra prestación da el dorado de FastAPI', async ({ page }) => {
  const response = await calculateInitialWithOtherBenefit(page)
  expect(response.request().headers().prefer).toBeUndefined()
  expect(await response.json()).toEqual(haberResult.value)
  await expectInitialGuarantees(page)
})

test('el retiro con otra prestación da el dorado de FastAPI', async ({ page }) => {
  const response = await calculateRetiroWithOtherBenefit(page)
  expect(response.request().headers().prefer).toBeUndefined()
  expect(await response.json()).toEqual(retiroResult.value)
  await expectRetiroGuarantees(page)
})

test('la pensión con bono da el dorado de FastAPI', async ({ page }) => {
  const response = await calculatePensionWithBonus(page)
  expect(response.request().headers().prefer).toBeUndefined()
  expect(await response.json()).toEqual(pensionResult.value)
  await expectPensionGuarantees(page)
})
