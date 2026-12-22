import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'
import { archivoDePlanilla } from './planilla'

test('carga CSV y remuneración manual, conserva la solicitud tras un rechazo y muestra el resultado de Prism', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/caso')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('group', { name: /^Revisá estos campos antes de seguir/ })).toBeFocused()
  await expect(page.getByLabel(/^Fecha de cese/)).toHaveAttribute('aria-invalid', 'true')

  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1961-05-20')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: 'Servicios', exact: true })).toBeFocused()

  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('group', { name: 'Agregá al menos un período de servicios.' })).toBeFocused()
  const serviceFile = await archivoDePlanilla(page, 'servicios')
  const headers = 'desde;hasta;tipo;con_aportes\n'
  const service = '2001-11-01;2026-10-31;dependencia;sí\n'
  await serviceFile.setInputFiles({
    name: 'servicios-invalidos.csv', mimeType: 'text/csv',
    buffer: Buffer.from(headers + service + '2026-12-01;2026-11-01;autonomo;sí\n'),
  })
  await expect(page.getByText(/Fila de servicios 2/)).toBeVisible()
  await expect(page.getByRole('group', { name: 'Servicio 1' })).toHaveCount(0)
  await serviceFile.setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv', buffer: Buffer.from(headers + service),
  })
  await expect(page.getByText('Se agregó 1 fila. Revisala antes de seguir.')).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('button', { name: 'Agregar remuneración' }).click()
  await page.getByLabel(/^Período devengado/).fill('2026-10')
  await page.getByLabel(/^Importe en pesos/).fill('3000000,25')
  await page.getByRole('button', { name: 'Atrás' }).click()
  await expect(page.getByLabel(/^Servicio desde/)).toHaveValue('2001-11-01')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByLabel(/^Importe en pesos/)).toHaveValue('3000000,25')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByRole('heading', { name: 'Revisión' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  const waitingForDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar solicitud JSON' }).press('Enter')
  const download = await waitingForDownload
  const payload = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(payload.remuneraciones).toEqual([{ periodo: '2026-10', monto: '3000000.25', tipo: 'dependencia' }])
  expect(payload.servicios).toEqual([{ desde: '2001-11-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }])
  expect(payload).not.toHaveProperty('promedio_actualizado')

  const calculationRoute = '**/v1/haber-inicial'
  await page.route(calculationRoute, (route) => route.fulfill({
    status: 422,
    json: {
      codigo: 'SOLICITUD_INVALIDA',
      mensaje: 'Revisá la remuneración informada.',
      detalles: [{ campo: 'remuneraciones.0.monto', problema: 'Importe fuera de rango.' }],
    },
  }), { times: 1 })
  const calculate = page.getByRole('button', { name: 'Calcular haber inicial' })
  await calculate.click()
  await expect(page.getByText('Revisá la remuneración informada.')).toBeVisible()
  // E1-07: el dato se nombra como lo ve la persona, y el botón lleva al campo sin borrar nada.
  await expect(page.getByText('Remuneraciones › 1.º › Monto: Importe fuera de rango.')).toBeVisible()
  await page.getByRole('button', { name: 'Corregir «Remuneraciones › 1.º › Monto»' }).click()
  const rejected = page.locator('[aria-invalid="true"]').first()
  await expect(rejected).toBeFocused()
  await expect(rejected).not.toHaveValue('')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByRole('heading', { name: 'Revisión', exact: true })).toBeVisible()

  const waitingForResult = page.waitForResponse((response) => new URL(response.url()).pathname === '/v1/haber-inicial')
  await calculate.click()
  const response = await waitingForResult
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual(payload)
  await expect(page).toHaveURL('/haber-inicial')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // Con remuneraciones mensuales, la carga pide el detalle del promedio (T-85) y Prism devuelve ese ejemplo dorado.
  expect(payload.detalle_promedio).toBe(true)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.387.099,73')
  // E1-07: el fundamento, junto al importe.
  await page.getByRole('button', { name: 'Ver fundamento de Haber inicial' }).click()
  const basis = page.getByRole('dialog', { name: 'Fundamento · Haber inicial' })
  await expect(basis).toContainText('mín($ 2.988.765,82; máx($ 444.158,46; $ 1.387.099,73))')
  await expect(basis).toContainText('Sin validar')
  await basis.getByRole('button', { name: 'Cerrar' }).click()
  // El desglose y las remuneraciones llegan plegados (#411).
  await page.getByText('Ver desglose numérico de componentes y topes').click()
  const breakdown = page.getByRole('table', { name: 'Componentes y topes' })
  await expect(breakdown.getByRole('row', { name: /Prestación Compensatoria/ })).toContainText('$ 131.546,39')
  await page.getByRole('button', { name: /Las 120 remuneraciones del promedio/ }).click()
  await expect(page.getByRole('heading', { name: 'Las 120 remuneraciones del promedio' })).toBeVisible()
  await page.getByRole('button', { name: /Trazabilidad del cálculo/ }).click()
  const trace = page.getByRole('region', { name: 'Trazabilidad del cálculo' })
  await expect(trace.getByRole('list', { name: 'Pasos del cálculo' }).getByRole('listitem')).toHaveCount(7)
  // T-114: al pie, los criterios que usa el ejemplo del detalle del promedio, sin validar.
  await expect(trace.getByRole('group', { name: '2 criterios de interpretación' })).toContainText('El SAC informado no entra en el promedio')
  // v5: los pasos llegan plegados; la fórmula y la norma, a un clic.
  await trace.getByRole('button', { name: 'Expandir fórmulas' }).click()
  await expect(trace.getByRole('link', { name: 'Boletín Oficial' }).first()).toHaveAttribute(
    'href', 'https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto',
  )
  await expect(page.getByText(/Resultado de demostración/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
