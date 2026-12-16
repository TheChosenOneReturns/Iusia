import { expect, test } from './fixtures'
import { archivoDePlanilla } from './planilla'

test('conserva la carga y muestra el ejemplo rural del contrato en Prism', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1966-04-15')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-rurales.csv', mimeType: 'text/csv',
    buffer: Buffer.from([
      'desde;hasta;tipo;con_aportes;regimen_diferencial',
      '1999-11-01;2011-10-31;dependencia;sí;',
      '2011-11-01;2026-10-31;dependencia;sí;rural',
    ].join('\n')),
  })
  const common = page.getByRole('group', { name: 'Servicio 1', exact: true }).getByLabel('Régimen del servicio')
  const rural = page.getByRole('group', { name: 'Servicio 2', exact: true }).getByLabel('Régimen del servicio')
  await expect(rural).toHaveValue('rural')
  // Dos regímenes en un caso se prorratean entre los dos (T-141); ceguera no se combina con otro.
  await common.selectOption('construccion')
  await expect(page.getByText(/la edad y los servicios se prorratean entre todas/)).toBeVisible()
  await common.selectOption('')
  await expect(page.getByText(/la edad y los servicios se prorratean entre todas/)).toHaveCount(0)
  await rural.selectOption('ceguera')
  // Ceguera elige la actividad del catálogo o, como acá, declara los requisitos de otra (T-55).
  await page.getByLabel(/^Actividad del régimen/).selectOption('otra')
  await page.getByLabel(/^Edad exigida por el régimen/).fill('66')
  await page.getByLabel(/^Años de servicios exigidos/).fill('20')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByLabel(/^Edad exigida por el régimen/)).toHaveAttribute('aria-invalid', 'true')
  await rural.selectOption('rural')
  await expect(page.getByLabel(/^Edad exigida por el régimen/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill('1000000')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByText(/muestra el ejemplo rural/)).toBeVisible()
  const waiting = page.waitForResponse((response) =>
    response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  expect(response.status()).toBe(200)
  expect(response.request().headers().prefer).toBe('example=regimen_diferencial_rural')
  const payload = response.request().postDataJSON()
  expect(payload.servicios[0]).not.toHaveProperty('regimen_diferencial')
  expect(payload.servicios[1]).toHaveProperty('regimen_diferencial', 'rural')
  expect(payload).not.toHaveProperty('requisitos_diferenciales')
  const detail = page.getByRole('region', { name: 'Régimen diferencial · Rural' })
  await expect(detail.getByText('Edad propia del régimen diferencial (años)')).toBeVisible()
  await expect(detail.getByText('Servicios exigidos en el régimen diferencial (años)')).toBeVisible()
  await expect(detail).toContainText('30,00')
  await expect(detail).toContainText('60,20')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 608.182,22')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
