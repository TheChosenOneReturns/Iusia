import { expect, type Page } from './fixtures'
import titleRequest from '../../../contracts/ejemplos/movilidad-titulo.solicitud.json' with { type: 'json' }
import badaroRequest from '../../../contracts/ejemplos/liquidacion-badaro.solicitud.json' with { type: 'json' }
import galletaRequest from '../../../contracts/ejemplos/liquidacion-galleta.solicitud.json' with { type: 'json' }
import curveRequest from '../../../contracts/ejemplos/liquidacion-ley-27426.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-54 (#174) con las solicitudes de los ejemplos de T-46. Los usan `liquidacionJudicial.spec.ts`
 * (Prism) y `liquidacionJudicial.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Separate = 'suplemento' | 'subsidios'
type LiquidationExample = {
  periodo_alta: string
  fecha_reclamo: string
  fecha_liquidacion: string
  haber_inicial_judicial: string
  tramos_sentencia?: { desde: string; hasta: string; formula: string; indice_badaro?: string }[]
  cobrado: ({ periodo: string; monto: string } & Partial<Record<Separate, string>>)[]
  fallo_abarca_subsidios?: boolean
  pagos_reconocidos?: { periodo: string; monto: string; concepto: string }[]
}

export const liquidationExamples = {
  galleta: galletaRequest.value as LiquidationExample,
  curve: curveRequest.value as LiquidationExample,
  badaro: badaroRequest.value as LiquidationExample,
}

/** Lo que la pantalla agrega siempre a la solicitud: los dos interruptores con su valor por defecto. */
export const withDefaults = (request: object) => ({ incluir_aguinaldo: true, tope_declarado_inconstitucional: false, ...request })

const separateLabels: Record<Separate, RegExp> = {
  suplemento: /^El suplemento del art\. 125 bis/,
  subsidios: /^Subsidios o bonos/,
}

const isCourtMovement = (response: { url(): string; request(): { method(): string; postDataJSON(): unknown } }) =>
  response.url().endsWith('/v1/movilidad') && response.request().method() === 'POST' &&
  Boolean((response.request().postDataJSON() as { tramos_sentencia?: unknown } | null)?.tramos_sentencia)

export async function calculateTitleMovement(page: Page) {
  const input = titleRequest.value
  const [tramo] = input.tramos_sentencia
  await page.goto('/movilidad')
  await page.getByLabel(/^Haber de partida/).fill(input.haber.replace('.', ','))
  await page.getByLabel(/^Período base/).fill(input.periodo_base)
  await page.getByLabel(/^Período final/).fill(input.periodo_hasta)
  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const interval = page.getByRole('group', { name: 'Tramo 1', exact: true })
  await interval.getByLabel(/^Desde/).fill(tramo.desde)
  await interval.getByLabel(/^Hasta/).fill(tramo.hasta)
  await interval.getByLabel(/^Fórmula indicada/).selectOption('titulo')
  await interval.getByRole('button', { name: 'Agregar ajuste' }).click()
  await interval.getByLabel(/^Mes del ajuste 1/).fill('1995-04')
  await interval.getByLabel(/^Porcentaje del ajuste 1/).fill(tramo.ajustes[0].porcentaje.replace('.', ','))

  // Sin regla, sin fuente y con el ajuste fuera del tramo, no se llama a la API.
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await expect(page.getByRole('group', { name: /^Revisá estos campos antes de calcular/ })).toBeFocused()
  await expect(interval.getByLabel(/^Regla del título/)).toHaveAttribute('aria-invalid', 'true')
  await expect(interval.getByLabel(/^Fuente de la regla/)).toHaveAttribute('aria-invalid', 'true')
  await expect(interval.getByLabel(/^Mes del ajuste 1/)).toHaveAccessibleDescription('El ajuste debe caer dentro del tramo.')

  await interval.getByLabel(/^Mes del ajuste 1/).fill(tramo.ajustes[0].periodo)
  await interval.getByLabel(/^Regla del título/).fill(tramo.norma)
  await interval.getByLabel(/^Fuente de la regla/).fill(tramo.fuente)
  const waiting = page.waitForResponse(isCourtMovement)
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(input)
  return response
}

/** `legal`: si el escenario legal también llega (Prism) o falta por no tener datos antes de abril 1995 (FastAPI). */
export async function expectTitleMovement(page: Page, { legal }: { legal: boolean }) {
  await expect(page.getByRole('heading', { name: 'Resultado de movilidad' })).toBeVisible()
  await expect(page.locator('#movilidad-veredicto')).toContainText('$ 464,76')
  await expect(page.getByRole('heading', { name: 'Con tramos de sentencia' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Criterio legal' })).toHaveCount(legal ? 1 : 0)
  if (!legal) {
    await expect(page.getByRole('form', { name: 'Haber y período de análisis' }).getByRole('status').filter({ hasText: 'anterior a abril 1995' }))
      .toContainText('Criterio legal')
  }
  const april = page.getByRole('table', { name: 'Importes y fuentes por mes' }).getByRole('row', { name: /04\/1994/ })
  await expect(april).toContainText('Regla del título')
  await expect(april).toContainText('3,28 % en abril de cada año (criterio Chocobar)')
  await expect(april).toContainText('Sentencia ficticia del ejemplo, considerando 6')
  await expect(april).toContainText('$ 464,76')

  // El siguiente paso lleva el tramo entero a la liquidación.
  await page.getByRole('link', { name: 'Liquidar la sentencia' }).click()
  await page.waitForURL('**/liquidacion')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-03-31')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2026-10')
  await page.getByLabel(/^Importe percibido/).fill('500000')
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
  const interval = page.getByRole('group', { name: 'Tramo 1', exact: true })
  await expect(interval.getByLabel(/^Fórmula indicada/)).toHaveValue('titulo')
  await expect(interval.getByLabel(/^Regla del título/)).toHaveValue(titleRequest.value.tramos_sentencia[0].norma)
  await expect(interval.getByLabel(/^Porcentaje del ajuste 1/)).toHaveValue('3,28')
}

export async function calculateLiquidation(page: Page, input: LiquidationExample) {
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Haber inicial judicial/).fill(input.haber_inicial_judicial)
  await page.getByLabel(/^Fecha del reclamo/).fill(input.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(input.fecha_liquidacion)
  await page.getByRole('button', { name: 'Continuar' }).click()

  const separate = (['suplemento', 'subsidios'] as const).filter((key) => input.cobrado.some((row) => row[key] !== undefined))
  await (await archivoDePlanilla(page, 'haberes')).setInputFiles({
    name: 'haberes.csv', mimeType: 'text/csv',
    buffer: Buffer.from([
      ['periodo', 'monto', ...separate].join(';'),
      ...input.cobrado.map((row) => [row.periodo, row.monto, ...separate.map((key) => row[key] ?? '')].join(';')),
    ].join('\n')),
  })
  await expect(page.getByRole('group', { name: 'Haber percibido 1', exact: true })).toBeVisible()
  // El CSV abre las columnas que trae; las otras quedan cerradas.
  for (const key of ['suplemento', 'subsidios'] as const) {
    const box = page.getByRole('checkbox', { name: separateLabels[key] })
    if (separate.includes(key)) await expect(box).toBeChecked()
    else await expect(box).not.toBeChecked()
  }
  if (input.fallo_abarca_subsidios) {
    await page.getByRole('checkbox', { name: /^El fallo computa los subsidios y bonos como pago a cuenta/ }).check()
  }

  // Los tramos y los pagos reconocidos van en el paso de ajustes opcionales.
  if ((input.tramos_sentencia ?? []).length > 0 || (input.pagos_reconocidos ?? []).length > 0) {
    await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
  }
  for (const [index, tramo] of (input.tramos_sentencia ?? []).entries()) {
    await page.getByRole('button', { name: 'Agregar tramo' }).click()
    const interval = page.getByRole('group', { name: `Tramo ${index + 1}`, exact: true })
    await interval.getByLabel(/^Desde/).fill(tramo.desde)
    await interval.getByLabel(/^Hasta/).fill(tramo.hasta)
    await interval.getByLabel(/^Fórmula indicada/).selectOption(tramo.formula)
    if (tramo.indice_badaro) await interval.getByLabel('Índice de salarios').selectOption(tramo.indice_badaro)
  }

  for (const [index, payment] of (input.pagos_reconocidos ?? []).entries()) {
    await page.getByRole('button', { name: 'Agregar pago reconocido' }).click()
    const row = page.getByRole('group', { name: `Pago reconocido ${index + 1}` })
    // Un mes que no está entre los percibidos se marca antes de llamar a la API.
    await row.getByLabel(/^Mes del pago/).fill('2008-01')
    await row.getByLabel(/^Monto reconocido/).fill(payment.monto.replace('.', ','))
    await row.getByLabel(/^Concepto del pago/).fill(payment.concepto)
    await page.getByRole('button', { name: 'Calcular liquidación' }).click()
    await expect(row.getByLabel(/^Mes del pago/)).toHaveAccessibleDescription('Ese mes no está entre los haberes percibidos.')
    await row.getByLabel(/^Mes del pago/).fill(payment.periodo)
  }

  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/liquidacion') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(withDefaults(input))
  await expect(page.getByRole('heading', { name: 'Resultado de liquidación' })).toBeFocused()
  return response
}

export const liquidationTable = (page: Page) => page.getByRole('table', { name: 'Importes de la liquidación por mes' })
const trace = (page: Page) => page.getByRole('region', { name: 'Trazabilidad de la liquidación' })

/** Galleta: el piso legal rige sobre la curva de la sentencia, y el suplemento y los subsidios se descuentan. */
export async function expectLegalFloor(page: Page) {
  const table = liquidationTable(page)
  expect(await table.locator('thead th').allTextContents()).toEqual([
    'Período', 'Percibido', 'Origen del cobro', 'Curva de la sentencia', 'Piso legal', 'Reajustado', 'Suplemento descontado', 'Subsidios descontados',
    'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Condición',
  ])
  const march = table.getByRole('row', { name: /03\/2024/ })
  await expect(march).toContainText('$ 216.787,81')
  await expect(march).toContainText('$ 220.405,22')
  await expect(march).toContainText('Rige el piso legal')
  const february = table.getByRole('row', { name: /02\/2024/ })
  await expect(february).toContainText('$ 15.129,03')
  await expect(february).toContainText('de $ 28.241,64 cobrados')
  await expect(trace(page)).toContainText('Meses en que rige el piso legal')
  await expect(trace(page)).toContainText('Subsidios y bonos cobrados')
}

/** Ley 27.426: la curva de la sentencia rige cuando supera al piso legal. */
export async function expectCourtCurve(page: Page) {
  const february = liquidationTable(page).getByRole('row', { name: /02\/2024/ })
  await expect(february).toContainText('$ 179.904,12')
  await expect(february).toContainText('$ 173.301,79')
  await expect(february).toContainText('Rige la sentencia')
}

/** Badaro con el INDEC: el pago reconocido se descuenta una vez, en su mes. */
export async function expectRecognizedPayment(page: Page) {
  const table = liquidationTable(page)
  expect(await table.locator('thead th').allTextContents()).toContain('Pago reconocido')
  const december = table.getByRole('row', { name: /12\/2006/ })
  await expect(december).toContainText('$ 150,00')
  await expect(december).toContainText('$ 287,97')
  await expect(trace(page)).toContainText('Pagos ya reconocidos')
  await expect(trace(page)).toContainText('Variación de Badaro')
}
