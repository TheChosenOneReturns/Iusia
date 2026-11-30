import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('carga servicios CSV y remuneración manual y exporta una solicitud que Prism acepta', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/caso')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('Revisá los campos marcados antes de seguir.')).toBeFocused()
  await expect(page.getByLabel(/^Fecha de cese/)).toHaveAttribute('aria-invalid', 'true')

  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1961-05-20')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: 'Servicios' })).toBeFocused()

  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText('Agregá al menos un período de servicios.')).toBeFocused()
  const serviceFile = page.getByLabel('Importar servicios desde CSV')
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

  const response = await request.post('http://localhost:4010/v1/haber-inicial', { data: payload })
  expect(response.status()).toBe(200)
})
