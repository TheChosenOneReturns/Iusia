import { expect, test } from './fixtures'
import fixture from '../../../contracts/ejemplos/haber-inicial-docente.solicitud.json' with { type: 'json' }
import expected from '../../../contracts/ejemplos/haber-inicial-docente.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

test('valida los años docentes y calcula el suplemento con FastAPI', async ({ page }, testInfo) => {
  const input = fixture.value
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/caso')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeAttached()
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByText('Régimen de jubilación').click()
  await page.getByRole('combobox', { name: 'Régimen', exact: true }).selectOption(input.regimen)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  // v5.2: los datos del régimen especial van en su propio paso.
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^Remuneración del cargo al cese/).fill(input.regimen_especial.remuneracion_cargo)
  await page.getByLabel(/^Años de servicios en el régimen/).fill(String(input.regimen_especial.anios_servicios_regimen))
  await page.getByLabel(/^Años frente a alumnos/).fill('28')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByLabel(/^Años frente a alumnos/)).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Los años frente a alumnos no pueden superar los del régimen.')).toBeVisible()
  await page.getByLabel(/^Años frente a alumnos/).fill(String(input.regimen_especial.anios_frente_a_alumnos))
  await page.getByRole('button', { name: 'Continuar' }).click()
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-docentes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...input.servicios.map(({ desde, hasta, tipo, con_aportes }) =>
      [desde, hasta, tipo, con_aportes ? 'sí' : 'no'].join(';'),
    )].join('\n')),
  })
  await expect(page.getByRole('group', { name: 'Servicio 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(input.promedio_actualizado)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByRole('heading', { name: 'Datos del régimen especial' })).toBeVisible()
  const pending = page.waitForResponse((response) =>
    response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(expected.value)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.312.000,00')
  const special = page.getByRole('region', { name: 'Régimen especial · Docente' })
  await expect(special).toContainText('$ 807.682,22')
  await expect(special).toContainText('$ 504.317,78')
  await expect(page.getByRole('region', { name: 'Requisitos' })).toContainText('Servicios docentes')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  const pendingDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Entregar', exact: true }).click()
  await page.getByRole('button', { name: 'Descargar Excel' }).click()
  const workbook = await pendingDownload
  expect(workbook.suggestedFilename()).toBe('iusia-haber-inicial-2026-11.xlsx')
  await workbook.saveAs(testInfo.outputPath(workbook.suggestedFilename()))
  await page.pdf({ path: testInfo.outputPath('iusia-haber-docente.pdf'), preferCSSPageSize: true })
})
