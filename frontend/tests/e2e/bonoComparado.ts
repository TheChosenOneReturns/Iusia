import dorado from '../../../contracts/ejemplos/comparativo-bono.solicitud.json' with { type: 'json' }
import { expect, type Page } from './fixtures'
import { archivoDePlanilla } from './planilla'

const { haber_inicial, cobrado, fecha_reclamo, fecha_liquidacion } = dorado.value

/** Abre el caso del contrato T-221, carga lo cobrado en Liquidación y compara con las fechas del ejemplo. */
export async function compararConBono(page: Page) {
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'cerca-del-minimo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(haber_inicial)),
  })
  await page.waitForURL('**/haber-inicial')
  await page.locator('html:not([data-nav-direction])').waitFor()

  await page.locator('a[href="/liquidacion"]').first().click()
  await page.getByLabel(/^Período de alta/).fill(haber_inicial.periodo_alta)
  await page.getByLabel(/^Haber inicial judicial/).fill('20000.00')
  await page.getByLabel(/^Fecha del reclamo/).fill(fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(fecha_liquidacion)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await (await archivoDePlanilla(page, 'haberes')).setInputFiles({
    name: 'haberes.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto', ...cobrado.map(({ periodo, monto }) => `${periodo};${monto}`)].join('\n')),
  })
  await expect(page.getByText(/6 haberes/).first()).toBeVisible()

  await page.locator('a[href="/comparativo"]').first().click()
  // Las fechas y lo cobrado que ya están en Liquidación vienen elegidos.
  await expect(page.getByRole('radio', { name: /Usar los haberes cargados en Liquidación/ })).toBeChecked()
  await expect(page.locator('#comparativo-reclamo')).toHaveValue(fecha_reclamo)
  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/comparativo') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  expect((await pedido).postDataJSON()).toEqual(dorado.value)
  await expect(page.getByRole('table', { name: 'El bono en las dos partes' })).toBeVisible()
}

/** Las cifras del ejemplo dorado: las dan Prism y FastAPI. */
export async function revisarElBono(page: Page) {
  await expect(page.getByRole('region', { name: 'El escenario que más paga' })).toContainText('Contando el bono, lo que se cobra por mes no cambia.')
  const tabla = page.getByRole('table', { name: 'El bono en las dos partes' })
  const fila = (nombre: string) => tabla.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nombre, exact: true }) })
  await expect(fila('Lo que pagó ANSES')).toContainText('$ 220.514,30')
  await expect(fila('Ley 27.426 en 2020')).toContainText('-$ 160.085,29')
  await expect(fila('Ley 27.426 en 2020')).toContainText('$ 514.158,46')
  await expect(fila('Ley 27.426 en 2020')).toContainText('Sin cambios')
  // Lo que se reclama no cambia por el bono.
  await page.getByText('Ver los escenarios en una tabla').click()
  await expect(page.getByRole('table', { name: 'Escenarios' }).getByRole('row', { name: /Ley 27\.426 en 2020/ })).toContainText('$ 179.799,49')

  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('Ley 27.426 en 2020', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByText('El bono, mes por mes').click()
  const noviembre = detalle.getByRole('table', { name: 'El bono de cada mes en Ley 27.426 en 2020' }).getByRole('row').filter({ hasText: '11/2026' })
  await expect(noviembre).toContainText('$ 35.166,52')
  await expect(noviembre).toContainText('$ 7.213,00')
  await expect(noviembre).toContainText('Decreto 1296/2026')
}
