import { expect, test } from './fixtures'
import monedas from '../../../contracts/ejemplos/conversion-moneda.solicitud.json' with { type: 'json' }

// T-81 contra Prism: las dos calculadoras devuelven los ejemplos del contrato (T-79).

const enviado = (page: import('@playwright/test').Page, ruta: string) =>
  page.waitForRequest((request) => request.url().endsWith(ruta) && request.method() === 'POST')

test('calcula los intereses de importes pegados desde una planilla', async ({ page }) => {
  await page.goto('/calculadoras')
  await expect(page.getByRole('heading', { name: 'Calculadoras', level: 1 })).toBeVisible()
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.locator('summary', { hasText: 'Desde una planilla' }).first().click()
  await page.getByRole('textbox', { name: /Pegá/ }).first()
    .fill('31/03/2024\t100000,00\tDiferencia de marzo 2024\n30/06/2025\t50000,00\tDiferencia de junio 2025\n15/01/2026\t25000,00')
  await page.getByRole('button', { name: /^Agregar/ }).filter({ hasNotText: 'importe' }).first().click()
  await expect(page.getByRole('group', { name: 'Fila 3' })).toBeVisible()

  const pedido = enviado(page, '/v1/intereses')
  await page.getByRole('button', { name: 'Calcular intereses' }).click()
  const request = await pedido
  expect(request.postDataJSON()).toEqual({
    fecha_liquidacion: '2026-11-30',
    tasa: 'pasiva_bcra',
    importes: [
      { fecha: '2024-03-31', monto: '100000.00', concepto: 'Diferencia de marzo 2024' },
      { fecha: '2025-06-30', monto: '50000.00', concepto: 'Diferencia de junio 2025' },
      { fecha: '2026-01-15', monto: '25000.00' },
    ],
  })

  const tabla = page.getByRole('table', { name: 'Intereses de cada importe' })
  await expect(tabla.getByRole('row').nth(1)).toContainText('$ 97.091,10')
  await expect(tabla.getByRole('row').last()).toContainText('$ 295.964,03')
})

test('actualiza importes con el IPC', async ({ page }) => {
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Actualizar importes', pressed: false }).click()
  await page.getByLabel(/^Período de destino/).fill('2026-10')
  const primera = page.getByRole('group', { name: 'Fila 1' })
  await primera.getByLabel(/^Período/).fill('2020-01')
  await primera.getByLabel(/^Importe/).fill('10000')
  await primera.getByLabel(/^Concepto/).fill('Cuota de enero 2020')
  await page.getByRole('button', { name: 'Agregar importe' }).click()
  const segunda = page.getByRole('group', { name: 'Fila 2' })
  await segunda.getByLabel(/^Período/).fill('2023-12')
  await segunda.getByLabel(/^Importe/).fill('150000')

  const pedido = enviado(page, '/v1/actualizacion')
  await page.getByRole('button', { name: 'Actualizar importes', exact: true }).last().click()
  const request = await pedido
  expect(request.postDataJSON()).toMatchObject({ serie: 'ipc', periodo_destino: '2026-10' })

  const tabla = page.getByRole('table', { name: 'Cada importe actualizado' })
  await expect(tabla.getByRole('row').nth(1)).toContainText('$ 441.152,97')
  await expect(page.getByRole('heading', { name: 'Total actualizado' })).toBeVisible()
})

test('pasa a pesos importes en monedas anteriores', async ({ page }) => {
  // T-236: el mes alcanza para saber la moneda; en junio 1985 se dice cuál.
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Monedas anteriores' }).click()
  await page.locator('summary', { hasText: 'Desde una planilla' }).first().click()
  await page.getByRole('textbox', { name: /Pegá/ }).first().fill([
    '11/1969\t45000,00\tSueldo de noviembre 1969', '03/1980\t1250000,00', '06/1985\t85000,00\t\tpesos argentinos', '08/1988\t1250,50', '06/1991\t5000000,00',
  ].join('\n'))
  await page.getByRole('button', { name: /^Agregar/ }).filter({ hasNotText: 'importe' }).first().click()
  await expect(page.getByRole('group', { name: 'Fila 3' }).getByLabel(/^Moneda/)).toHaveValue('pesos_argentinos')

  const pedido = enviado(page, '/v1/conversion-moneda')
  await page.getByRole('button', { name: 'Convertir a pesos' }).click()
  expect((await pedido).postDataJSON()).toEqual(monedas.value)

  const tabla = page.getByRole('table', { name: 'Cada importe en pesos' })
  await expect(tabla.getByRole('row').nth(2)).toContainText('0,0000125')
  await expect(tabla.getByRole('row').last()).toContainText('$ 500,13')
})
