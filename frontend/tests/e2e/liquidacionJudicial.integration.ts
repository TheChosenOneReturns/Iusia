import { expect, test } from './fixtures'
import titleResult from '../../../contracts/ejemplos/movilidad-titulo.resultado.json' with { type: 'json' }
import badaroResult from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json' with { type: 'json' }
import galletaResult from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json' with { type: 'json' }
import curveResult from '../../../contracts/ejemplos/liquidacion-ley-27426.resultado.json' with { type: 'json' }
import {
  calculateLiquidation, calculateTitleMovement, expectCourtCurve, expectLegalFloor, expectRecognizedPayment, expectTitleMovement,
  liquidationExamples,
} from './liquidacionJudicial'

// T-54 (#174) contra el motor: los ejemplos de T-46 son la salida de FastAPI, mes a mes.

type Month = { periodo: string; haber_judicial?: string; piso_legal?: string; haber_reajustado: string; pago_reconocido?: string; diferencia: string }
const month = (result: { meses: Month[] }, periodo: string) => result.meses.find((entry) => entry.periodo === periodo)!

test.beforeEach(async ({ page }) => {
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
})

test('la regla del título calcula antes de abril 1995 aunque el criterio legal no tenga datos', async ({ page }) => {
  const response = await calculateTitleMovement(page)
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual(titleResult.value)
  await expectTitleMovement(page, { legal: false })
})

test('un mes en que rige el piso legal (Galleta)', async ({ page }) => {
  const response = await calculateLiquidation(page, liquidationExamples.galleta)
  const result = await response.json()
  expect(result).toEqual(galletaResult.value)
  const march = month(result, '2024-03')
  expect(march.haber_reajustado).toBe(march.piso_legal)
  expect(march.haber_reajustado).not.toBe(march.haber_judicial)
  await expectLegalFloor(page)
})

test('un mes en que rige la curva de la sentencia', async ({ page }) => {
  const response = await calculateLiquidation(page, liquidationExamples.curve)
  const result = await response.json()
  expect(result).toEqual(curveResult.value)
  const february = month(result, '2024-02')
  expect(february.haber_reajustado).toBe(february.haber_judicial)
  expect(february.haber_reajustado).not.toBe(february.piso_legal)
  await expectCourtCurve(page)
})

test('un pago reconocido se descuenta una sola vez, en su mes', async ({ page }) => {
  const response = await calculateLiquidation(page, liquidationExamples.badaro)
  const result = await response.json()
  expect(result).toEqual(badaroResult.value)
  expect(result.meses.filter((entry: Month) => entry.pago_reconocido !== undefined)).toEqual([month(result, '2006-12')])
  expect(month(result, '2006-12')).toMatchObject({ pago_reconocido: '150.00', diferencia: '287.97' })
  await expectRecognizedPayment(page)
})
