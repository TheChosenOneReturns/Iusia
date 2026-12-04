import { expect, test } from './fixtures'
import titleResult from '../../../contracts/ejemplos/movilidad-titulo.resultado.json' with { type: 'json' }
import badaroResult from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json' with { type: 'json' }
import galletaResult from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json' with { type: 'json' }
import curveResult from '../../../contracts/ejemplos/liquidacion-ley-27426.resultado.json' with { type: 'json' }
import {
  calculateLiquidation, calculateTitleMovement, expectCourtCurve, expectLegalFloor, expectRecognizedPayment, expectTitleMovement,
  liquidationExamples, liquidationTable,
} from './liquidacionJudicial'

// T-54 (#174): movilidad y liquidación judicial avanzadas contra los ejemplos de Prism (T-46).

test('la regla del título manda la regla, la fuente y el ajuste, y la lleva a la liquidación', async ({ page }) => {
  const response = await calculateTitleMovement(page)
  expect(response.request().headers().prefer).toBe('example=regla_del_titulo')
  expect(await response.json()).toEqual(titleResult.value)
  await expectTitleMovement(page, { legal: true })
})

test('Galleta: el piso legal rige y el suplemento y los subsidios se descuentan, también impresos en A4', async ({ page }) => {
  const response = await calculateLiquidation(page, liquidationExamples.galleta)
  expect(response.request().headers().prefer).toBe('example=galleta')
  expect(await response.json()).toEqual(galletaResult.value)
  await expectLegalFloor(page)

  // A4 apaisado con 10 mm de margen: 277 mm, unos 1047 px. La tabla entra entera, con todas sus columnas.
  await page.setViewportSize({ width: 1047, height: 740 })
  await page.emulateMedia({ media: 'print' })
  const table = liquidationTable(page)
  await expect(table.locator('thead th', { hasText: 'Piso legal' })).toBeVisible()
  await expect(table.locator('thead th', { hasText: 'Subsidios descontados' })).toBeVisible()
  const fits = await table.evaluate((element) => element.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)
  expect(fits).toBe(true)
})

test('la curva de la sentencia rige cuando supera al piso legal', async ({ page }) => {
  const response = await calculateLiquidation(page, liquidationExamples.curve)
  expect(response.request().headers().prefer).toBe('example=ley_27426_curva_judicial')
  expect(await response.json()).toEqual(curveResult.value)
  await expectCourtCurve(page)
})

test('Badaro con el índice del INDEC y un pago reconocido que se descuenta una vez', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateLiquidation(page, liquidationExamples.badaro)
  expect(response.request().headers().prefer).toBe('example=badaro_indec')
  expect(await response.json()).toEqual(badaroResult.value)
  await expectRecognizedPayment(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
