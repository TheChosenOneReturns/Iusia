import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'
import fixture from '../../../contracts/ejemplos/liquidacion.solicitud.json' with { type: 'json' }

test('liquida el caso de referencia con el coeficiente real del BCRA', async ({ page }) => {
  const body = fixture.value
  await page.goto('/liquidacion')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await page.getByLabel(/^Período de alta/).fill(body.periodo_alta)
  await page.getByLabel(/^Fecha del reclamo/).fill(body.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(body.fecha_liquidacion)
  await page.getByLabel(/^Haber inicial judicial/).fill(body.haber_inicial_judicial)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill(body.cobrado[0].periodo)
  await page.getByLabel(/^Importe percibido/).fill(body.cobrado[0].monto)

  const waitingForResult = page.waitForResponse((response) =>
    response.url() === 'http://localhost:8000/v1/liquidacion' && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const response = await waitingForResult
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual(body)
  const result = await response.json()
  expect(result.totales).toEqual({ capital: '100000.00', intereses: '3107.10', total: '103107.10' })
  expect(result.meses[0].coeficiente_interes).toBe('1.031071')

  const report = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(report.getByText('$ 103.107,10', { exact: true }).first()).toBeVisible()
  const month = report.getByRole('row', { name: /09\/2026/ })
  await expect(month).toContainText('$ 3.107,10')
  await expect(month).toContainText('1,031071')
  await expect(report.getByRole('region', { name: 'Trazabilidad de la liquidación' })).toContainText(/BCRA/)

  const waitingForExcel = page.waitForEvent('download')
  await report.getByRole('button', { name: 'Entregar', exact: true }).click()
  await report.getByRole('button', { name: 'Descargar Excel' }).click()
  const excel = await waitingForExcel
  expect(excel.suggestedFilename()).toBe('iusia-liquidacion.xlsx')
  expect((await readFile(await excel.path())).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))

  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('form', { name: 'Datos de la sentencia' })).toBeHidden()
  await expect(report.getByRole('table', { name: 'Importes de la liquidación por mes' })).toBeVisible()
  await expect(report.getByRole('button', { name: 'Imprimir / Guardar PDF' })).toBeHidden()
})
