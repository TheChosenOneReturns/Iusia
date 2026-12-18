import simulacion from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/comparativo.solicitud.json' with { type: 'json' }
import { expect, test } from './fixtures'

// T-72 contra FastAPI: el caso del ejemplo del contrato (cese 08/2015, 120 remuneraciones) abierto como solicitud
// guardada, comparado con fechas y liquidado con el escenario que más paga. Los importes son los del ejemplo dorado.
test('compara los escenarios con el backend real y Liquidación reproduce el total', async ({ page }) => {
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-2015.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()

  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('120 remuneraciones')
  await page.getByLabel(/^Fecha del reclamo administrativo/).fill('2026-03-31')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  const comparacion = page.waitForResponse((response) => response.url().endsWith('/v1/comparativo') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const respuesta = await comparacion
  expect(respuesta.status()).toBe(200)
  expect(respuesta.request().postDataJSON()).toMatchObject({ fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30' })

  await expect(page.getByRole('region', { name: 'El escenario que más paga' })).toContainText('ISBIC y Ley 27.426 en 2020')
  const tabla = page.getByRole('table', { name: 'Escenarios' })
  await expect(tabla.getByRole('row', { name: /^Cálculo legal/ })).toContainText('$ 0,00')
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 en 2020/ })).toContainText('$ 4.713.524,48')
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 hasta 06\/2024/ })).toContainText('$ 2.842.680,33')

  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('ISBIC y Ley 27.426 en 2020', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('7854.64')
  await page.getByRole('button', { name: 'Continuar' }).click()
  // El haber que sugiere es el inicial que calculó Iusia ($ 7.106,29): el mismo con que el comparativo estimó lo cobrado.
  await expect(page.getByLabel(/^Haber que otorgó ANSES al alta/)).toHaveValue('7106.29')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  const liquidacion = page.waitForResponse((response) => response.url().endsWith('/v1/liquidacion') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  expect((await liquidacion).status()).toBe(200)
  await expect(page.getByRole('region', { name: 'Resultado de liquidación' })).toContainText('4.713.524,48')
})

// E1-01. La simulación reabierta debe conservar la misma solicitud que produjo el haber.
test('retoma la simulación guardada en Casos y pasa el escenario a Liquidación', async ({ page }) => {
  await page.goto('/casos')
  await page.getByRole('button', { name: 'Abrir Pérez Ficticio, Juan' }).click()
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('modo simulación')

  const comparacion = page.waitForResponse((r) => r.url().endsWith('/v1/comparativo') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const respuesta = await comparacion
  expect(respuesta.request().postDataJSON()).toEqual({ haber_inicial: simulacion.value })
  expect(respuesta.status()).toBe(200)
  const datos = await respuesta.json()
  expect(datos.periodo_alta).toBe(simulacion.value.periodo_alta)
  await expect(page.getByText(/Tu caso tiene alta en/)).toHaveCount(0)
  const detalle = page.locator('details.comparativo-detalle').first()
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue(datos.periodo_alta)
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue(datos.escenarios[0].haber_inicial)
})
