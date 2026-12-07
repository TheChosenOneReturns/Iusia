import { expect, test } from './fixtures'

// T-75 contra Prism: pagos a cuenta y aporte al INSSJP. Con esos campos, la pantalla pide el ejemplo del contrato
// `pagos_y_aporte_inssjp` (contracts/ejemplos/liquidacion-pagos.resultado.json) y muestra el neto que informa.
test('liquida con pagos a cuenta y el aporte al INSSJP y muestra el neto', async ({ page }) => {
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill('2026-01')
  await page.getByLabel(/^Haber inicial judicial/).fill('500000.00')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2026-01')
  await page.getByLabel(/^Importe percibido/).fill('349299.32')
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()

  await page.getByRole('button', { name: 'Agregar pago a cuenta' }).click()
  await page.getByLabel('Fecha del pago 1').fill('2026-07-15')
  await page.getByLabel('Importe pagado 1').fill('400000.00')
  await page.getByLabel('Concepto 1 (opcional)').fill('Pago parcial de la sentencia')
  await page.getByRole('radio', { name: /^General: 3 %/ }).check()

  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/liquidacion') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const enviado = await pedido
  expect(enviado.headers()['prefer']).toBe('example=pagos_y_aporte_inssjp')
  expect(enviado.postDataJSON()).toMatchObject({
    aporte_inssjp: 'general',
    pagos_a_cuenta: [{ fecha: '2026-07-15', monto: '400000.00', concepto: 'Pago parcial de la sentencia' }],
  })

  await expect(page.getByRole('heading', { name: 'Neto a cobrar' })).toBeVisible()
  await expect(page.getByLabel('Del total a lo que se cobra')).toContainText('$ 873.858,46')
  const pagos = page.getByRole('table', { name: 'Imputación de cada pago a cuenta' })
  await expect(pagos.getByRole('row')).toHaveCount(4)
  await expect(pagos).toContainText('$ 44.091,70')
})
