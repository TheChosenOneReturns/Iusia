import { expect, test } from './fixtures'
import galletaRequest from '../../../contracts/ejemplos/liquidacion-galleta.solicitud.json' with { type: 'json' }
import comparativoSolicitud from '../../../contracts/ejemplos/comparativo.solicitud.json' with { type: 'json' }
import comparativoResultado from '../../../contracts/ejemplos/comparativo.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

test('Liquidación muestra estado mixto, aviso no bloqueante de duplicación y origen por período (Prism)', async ({ page }) => {
  const input = galletaRequest.value
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha del reclamo/).fill(input.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(input.fecha_liquidacion)
  await page.getByLabel(/^Haber inicial judicial/).fill(input.haber_inicial_judicial)
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('checkbox', { name: /^El suplemento del art\. 125 bis/ }).check()
  await page.getByRole('checkbox', { name: /^Subsidios o bonos/ }).check()
  await page.getByRole('checkbox', { name: /^El fallo computa los subsidios y bonos/ }).check()

  // Importa cobros desde CSV (informados) y agrega un hueco intencional quitando el segundo mes.
  const csv = [
    'periodo;monto;suplemento;subsidios',
    ...input.cobrado.map((row) => [row.periodo, row.monto, row.suplemento ?? '', row.subsidios ?? ''].join(';')),
  ].join('\n')
  await (await archivoDePlanilla(page, 'haberes')).setInputFiles({
    name: 'haberes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  })
  await expect(page.getByRole('region', { name: 'Estado de la serie de cobros' })).toContainText('Serie informada sin recibos confirmados')

  // Verifica el aviso no bloqueante por posible duplicación en paso 2.
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
  await page.getByRole('button', { name: 'Agregar pago reconocido' }).click()
  await page.getByLabel(/^Mes del pago 1/).fill('2024-02')
  await page.getByLabel(/^Monto reconocido 1/).fill('1000')
  await page.getByLabel(/^Concepto del pago 1/).fill('Pago parcial')
  await page.getByRole('button', { name: 'Agregar pago a cuenta' }).click()
  await page.getByLabel(/^Fecha del pago 1/).fill('2024-02-20')
  await page.getByLabel(/^Importe pagado 1/).fill('500')
  await expect(page.getByText('Revisá posibles descuentos duplicados')).toBeVisible()

  // Quita los ajustes extra para que Prism devuelva el ejemplo de Galleta.
  await page.getByRole('button', { name: 'Quitar pago reconocido 1' }).click()
  await page.getByRole('button', { name: 'Quitar pago a cuenta 1' }).click()
  const responsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/v1/liquidacion') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  expect((await responsePromise).status()).toBe(200)

  const result = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(result.getByRole('region', { name: 'Control de conceptos y descuentos' })).toBeVisible()
  await result.getByRole('button', { name: 'Todas las columnas' }).click()
  await expect(result.getByRole('columnheader', { name: 'Origen del cobro' })).toBeVisible()
  await result.getByRole('button', { name: 'Ver detalle de 02/2024' }).click()
  const dialog = page.getByRole('dialog', { name: '02/2024' })
  await expect(dialog.getByText('Planilla informada')).toBeVisible()
})

test('Comparar escenarios identifica series incompletas/mixtas cargadas en Liquidación (Prism)', async ({ page }) => {
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-comparativo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(comparativoSolicitud.value.haber_inicial)),
  })
  await expect(page.getByText('Solicitud abierta: caso-comparativo.json')).toBeVisible()
  // Inicio pasa solo al resultado: hacer clic en «Ver resultado» compite con esa transición.
  await page.waitForURL('**/haber-inicial')
  await page.locator('html:not([data-nav-direction])').waitFor()
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()

  await page.locator('a[href="/liquidacion"]').first().click()
  await page.getByLabel(/^Período de alta/).fill('2026-01')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByLabel(/^Haber inicial judicial/).fill('500000')
  await page.getByRole('button', { name: 'Continuar' }).click()

  // Un mes cargado a mano y el resto completado: el ejemplo de Prism empieza en noviembre 2025 y deja un hueco.
  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2025-08')
  await page.getByLabel(/^Importe percibido/).fill('350000')
  await page.getByRole('radio', { name: /^Desde el haber del alta/ }).check()
  await page.getByLabel(/^Haber que otorgó ANSES al alta/).fill('350000')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByRole('region', { name: 'Estado de la serie de cobros' })).toContainText('Serie incompleta (no documentada)')

  await page.locator('a[href="/comparativo"]').first().click()
  const form = page.getByRole('form', { name: 'Datos del comparativo' })
  await expect(form).toContainText('Serie incompleta (no documentada)')
  await form.getByRole('radio', { name: /Usar los haberes cargados en Liquidación/ }).check()
  await expect(form.getByRole('note')).toContainText('Un faltante impide presentar la serie como íntegramente documentada.')

  // Interceptamos /v1/comparativo devolviendo cobrado='informado' para comprobar que el resultado tampoco se rotula documentado.
  await page.route('**/v1/comparativo', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...comparativoResultado.value, cobrado: 'informado' }),
    })
  })
  await form.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('region', { name: 'El escenario que más paga' })).toContainText('Serie incompleta')
  await expect(page.getByRole('heading', { name: 'Serie incompleta (no documentada)' })).toBeVisible()
})
