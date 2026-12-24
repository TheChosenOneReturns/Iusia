import { expect, test } from './fixtures'

// T-78 contra Prism: la zona austral en el retiro, la pensión y la liquidación. Con la zona, cada pantalla pide el
// ejemplo `zona_austral` del contrato (T-76) y muestra la bonificación que informa.

const enviado = (page: import('@playwright/test').Page, ruta: string) =>
  page.waitForRequest((request) => request.url().endsWith(ruta) && request.method() === 'POST')

test('el retiro manda la zona y muestra la bonificación en el cobro del mes', async ({ page }) => {
  await page.goto('/retiro-invalidez')
  const form = page.getByRole('form', { name: 'Datos del retiro' })
  await form.getByLabel(/^Período de alta/).fill('2026-11')
  await form.getByLabel(/^Fecha de invalidez/).fill('2026-09-30')
  await form.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await form.getByLabel(/^Fecha de nacimiento/).fill('1975-03-10')
  await form.getByLabel(/^Incapacidad dictaminada/).fill('70')
  await form.getByRole('button', { name: 'Continuar' }).click()
  await form.getByLabel(/^Condición del aportante/).selectOption('regular')
  await form.getByLabel('Simular con ingreso base informado').check()
  await form.getByLabel(/^Ingreso base informado/).fill('2265345.52')
  await form.locator('summary', { hasText: 'Zona austral' }).click()
  await form.getByLabel(/^Zona de residencia/).selectOption('santa_cruz')

  const pedido = enviado(page, '/v1/retiro-invalidez')
  await page.getByRole('button', { name: 'Calcular retiro' }).click()
  const request = await pedido
  expect(request.headers()['prefer']).toBe('example=zona_austral')
  expect(request.postDataJSON()).toMatchObject({ zona_austral: 'santa_cruz' })

  const cobro = page.getByRole('region', { name: 'Haber del retiro por invalidez' }).getByRole('region', { name: 'Cobro del mes de alta' })
  await expect(cobro.getByRole('row', { name: /Bonificación por zona austral/ })).toContainText('$ 634.296,74')
  await expect(cobro.getByRole('row', { name: /Total del mes/ })).toContainText('$ 2.220.038,60')
})

test('la pensión manda la zona de cada beneficiario y muestra su bonificación', async ({ page }) => {
  await page.goto('/pension')
  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de fallecimiento/).fill('2026-10-15')
  await page.getByLabel(/^Haber al fallecimiento/).fill('1500000.00')
  const first = page.getByRole('group', { name: 'Beneficiario 1' })
  await first.getByLabel(/^Vínculo/).selectOption('conyuge')
  await first.getByLabel(/^Identificador/).fill('Cónyuge')
  await first.getByLabel(/^Zona austral/).selectOption('neuquen')
  await page.getByRole('button', { name: 'Agregar beneficiario' }).click()
  const second = page.getByRole('group', { name: 'Beneficiario 2' })
  await second.getByLabel(/^Identificador/).fill('Hijo 2')
  await second.getByLabel(/^Fecha de nacimiento/).fill('2016-08-20')

  const pedido = enviado(page, '/v1/pension')
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const request = await pedido
  expect(request.headers()['prefer']).toBe('example=zona_austral')
  const body = request.postDataJSON()
  expect(body.beneficiarios[0]).toMatchObject({ tipo: 'conyuge', zona_austral: 'neuquen' })
  expect(body.beneficiarios[1]).not.toHaveProperty('zona_austral')

  await page.getByText('Ver las partes en una tabla, con su fórmula').click()
  const tabla = page.getByRole('table', { name: 'Importe y derecho por beneficiario' })
  await expect(tabla.getByRole('columnheader', { name: 'Zona austral' })).toBeVisible()
  await expect(tabla.getByRole('row', { name: /^Cónyuge/ })).toContainText('$ 272.727,27')
  await expect(page.getByRole('region', { name: 'Cobro del mes de alta' }).getByRole('row', { name: /Bonificación por zona austral/ }))
    .toContainText('$ 381.818,18')
})

test('la liquidación manda la zona y suma la bonificación al capital', async ({ page }) => {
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
  await page.locator('summary', { hasText: 'Zona austral' }).click()
  await page.getByLabel(/^Zona de residencia/).selectOption('chubut')

  const pedido = enviado(page, '/v1/liquidacion')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const request = await pedido
  expect(request.headers()['prefer']).toBe('example=zona_austral')
  expect(request.postDataJSON()).toMatchObject({ zona_austral: 'chubut' })

  await expect(page.getByText(/de bonificación por zona austral\./)).toContainText('Incluye $ 567.493,37')
  const mensual = page.getByRole('table', { name: 'Importes de la liquidación por mes' })
  await expect(mensual.getByRole('row', { name: /Totales informados/ })).toContainText('$ 567.493,37')
})
