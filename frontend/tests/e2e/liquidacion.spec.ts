import { expect, test } from './fixtures'
import fixture from '../../../contracts/ejemplos/liquidacion.solicitud.json' with { type: 'json' }
import resultFixture from '../../../contracts/ejemplos/liquidacion.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

test('importa haberes, conserva la carga tras un rechazo y presenta la liquidación de demostración', async ({ page }) => {
  const body = fixture.value
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/liquidacion')
  // v5.2: la liquidación va en pasos; el primero valida solo los datos de la sentencia.
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('group', { name: 'Revisá estos campos antes de liquidar' })).toBeFocused()
  await page.getByLabel(/^Período de alta/).fill(body.periodo_alta)
  await page.getByLabel(/^Fecha del reclamo/).fill(body.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(body.fecha_liquidacion)
  await page.getByLabel(/^Haber inicial judicial/).fill('1100000,00')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  await expect(page.getByRole('group', { name: 'Agregá al menos un haber percibido.' })).toBeFocused()
  const csv = await archivoDePlanilla(page, 'haberes')
  await csv.setInputFiles({
    name: 'haberes-invalidos.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('periodo;monto\n2026-09;1000000,00\n2026-10;-2,00'),
  })
  await expect(page.getByText(/Fila de haberes 2/)).toBeVisible()
  await expect(page.getByRole('group', { name: 'Haber percibido 1' })).toHaveCount(0)
  await csv.setInputFiles({
    name: 'haberes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('periodo;monto\n2026-09;1000000,00'),
  })
  const payment = page.getByRole('group', { name: 'Haber percibido 1' })
  await expect(payment.getByLabel(/^Importe percibido/)).toHaveValue('1000000.00')

  await page.route('**/v1/liquidacion', (route) => route.fulfill({
    status: 422,
    json: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'El motor rechazó el período informado.' },
  }), { times: 1 })
  const calculate = page.getByRole('button', { name: 'Calcular liquidación' })
  await calculate.click()
  await expect(page.getByText('El motor rechazó el período informado.')).toBeVisible()
  await expect(payment.getByLabel(/^Período percibido/)).toHaveValue('2026-09')

  const waitingForResult = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/v1/liquidacion' && response.request().method() === 'POST',
  )
  await calculate.click()
  const response = await waitingForResult
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual(body)
  await expect(page.getByRole('heading', { name: 'Resultado de liquidación' })).toBeFocused()
  await expect(page.getByText(/Resultado de demostración/)).toBeVisible()
  const table = page.getByRole('table', { name: 'Importes de la liquidación por mes' })
  await expect(table.getByRole('row', { name: /09\/2026/ })).toContainText('$ 102.500,00')
  await expect(page.getByRole('region', { name: 'Trazabilidad de la liquidación' }).getByRole('list', { name: 'Pasos del cálculo' }).locator(':scope > li')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('imprime todos los períodos, totales y fórmulas aunque se filtre el informe en pantalla', async ({ page }) => {
  const body = fixture.value
  const result = resultFixture.value
  const prescribed = { ...result.meses[0], periodo: '2024-08', prescripto: true, total: '0.00' }
  await page.route('**/v1/liquidacion', (route) => route.fulfill({
    json: { ...result, meses: [prescribed, ...result.meses] },
  }))
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill(body.periodo_alta)
  await page.getByLabel(/^Fecha del reclamo/).fill(body.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(body.fecha_liquidacion)
  await page.getByLabel(/^Haber inicial judicial/).fill(body.haber_inicial_judicial)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await (await archivoDePlanilla(page, 'haberes')).setInputFiles({
    name: 'haberes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('periodo;monto\n2026-09;1000000,00'),
  })
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()

  const table = page.getByRole('table', { name: 'Importes de la liquidación por mes' })
  const hiddenPeriod = table.locator('tbody tr').filter({ hasText: '08/2024' })
  const totals = table.locator('tfoot')
  const firstFormula = page.getByRole('region', { name: 'Trazabilidad de la liquidación' })
    .getByText(result.trazabilidad[0].formula, { exact: true })

  await page.getByRole('button', { name: /^Vigentes/ }).click()
  // v5: los pasos de la trazabilidad empiezan cerrados.
  await expect(hiddenPeriod).toBeHidden()
  await expect(totals).toBeHidden()
  await expect(firstFormula).toBeHidden()

  await page.emulateMedia({ media: 'print' })
  await expect(hiddenPeriod).toBeVisible()
  await expect(totals).toContainText('$ 102.500,00')
  await expect(totals).toBeVisible()
  await expect(firstFormula).toBeVisible()

  await page.emulateMedia({ media: 'screen' })
  await expect(hiddenPeriod).toBeHidden()
  await expect(firstFormula).toBeHidden()
})
