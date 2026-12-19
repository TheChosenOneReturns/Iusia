import { abrirEjemplo } from './abrirEjemplo'
import { expect, test } from './fixtures'

// DESIGN.md §3.6 contra FastAPI: carga → haber inicial → movilidad → liquidación sin tipear dos veces un monto.
test('lleva el haber del caso de ejemplo hasta la liquidación con el backend real', async ({ page }) => {
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await abrirEjemplo(page)
  await expect(page.getByRole('region', { name: 'Cobro del mes de alta' })).toBeVisible()

  await page.getByRole('link', { name: 'Proyectar con movilidad' }).click()
  await expect(page.getByLabel(/^Haber de partida/)).toHaveValue('1253182.22')
  await page.getByLabel(/^Período final/).fill('2026-12')
  const movement = page.waitForResponse((response) => response.url().endsWith('/v1/movilidad') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  expect((await movement).request().postDataJSON()).toMatchObject({ haber: '1253182.22', periodo_base: '2026-11', treinta_anios_efectivos: true })

  await page.getByRole('link', { name: 'Liquidar la sentencia' }).click()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('1253182.22')
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue('2026-11')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-11-15')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-12-01')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2026-11')
  await page.getByLabel(/^Importe percibido/).fill('1000000.00')
  const liquidation = page.waitForResponse((response) => response.url().endsWith('/v1/liquidacion') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const response = await liquidation
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toMatchObject({ haber_inicial_judicial: '1253182.22', periodo_alta: '2026-11' })
  await expect(page.getByRole('region', { name: 'Resultado de liquidación' })).toBeVisible()

  const thread = page.getByRole('navigation', { name: 'Etapas del caso' })
  await thread.getByRole('button', { expanded: false }).click()
  for (const stage of ['Carga', 'Haber inicial', 'Movilidad', 'Liquidación']) {
    await expect(thread.getByText(stage, { exact: true })).toBeVisible()
  }
  await expect(thread.getByRole('link', { name: /^Movilidad \(hecha el/ })).toBeVisible()
})
