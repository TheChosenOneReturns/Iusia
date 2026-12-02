import { expect, test, type Page } from '@playwright/test'
import pension from '../../../contracts/ejemplos/pension.solicitud.json' with { type: 'json' }
import pensionResult from '../../../contracts/ejemplos/pension.resultado.json' with { type: 'json' }
import activity from '../../../contracts/ejemplos/pension-en-actividad.solicitud.json' with { type: 'json' }
import activityResult from '../../../contracts/ejemplos/pension-en-actividad.resultado.json' with { type: 'json' }

async function dates(page: Page, input: { periodo_alta: string; fecha_fallecimiento: string }) {
  await page.getByRole('form', { name: 'Datos de la pensión' }).getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de fallecimiento/).fill(input.fecha_fallecimiento)
}

function calculation(page: Page) {
  return page.waitForResponse((response) =>
    response.url().endsWith('/v1/pension') && response.request().method() === 'POST',
  )
}

test('muestra la prorrata de la pensión de un jubilado contra FastAPI', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const input = pension.value
  await page.goto('/caso')
  await page.getByRole('link', { name: 'Calcular pensión por fallecimiento' }).click()
  await dates(page, input)
  await page.getByLabel(/^Haber al fallecimiento/).fill(input.causante.haber)
  for (const [index, beneficiary] of input.beneficiarios.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Agregar beneficiario' }).click()
    const form = page.getByRole('group', { name: 'Beneficiario ' + (index + 1), exact: true })
    await form.getByLabel(/^Vínculo/).selectOption(beneficiary.tipo)
    await form.getByLabel(/^Identificador/).fill(beneficiary.etiqueta)
    if (beneficiary.fecha_nacimiento) await form.getByLabel(/^Fecha de nacimiento/).fill(beneficiary.fecha_nacimiento)
    if (beneficiary.incapacitado) await form.getByLabel('Incapacidad laboral al fallecimiento').check()
  }
  const pending = calculation(page)
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(pensionResult.value)
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText('$ 1.499.999,99')
  const table = page.getByRole('table', { name: 'Importe y derecho por beneficiario' })
  await expect(table.getByRole('row', { name: /^Hijo 4/ })).toContainText('Sin derecho')
  await expect(table.getByRole('row', { name: /^Cónyuge/ })).toContainText('45,4545 %')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('calcula la pensión en actividad con ingreso base y convivencia', async ({ page }) => {
  const input = activity.value
  await page.goto('/pension')
  await dates(page, input)
  await page.getByLabel(/^Situación del causante/).selectOption('en_actividad')
  await page.getByLabel(/^Condición del aportante/).selectOption(input.causante.condicion_aportante)
  await page.getByLabel('Simular con ingreso base informado').check()
  await page.getByLabel(/^Ingreso base informado/).fill(input.causante.ingreso_base)
  await page.getByLabel(/^Vínculo/).selectOption('conviviente')
  await page.getByLabel(/^Identificador/).fill(input.beneficiarios[0].etiqueta)
  await page.getByLabel(/^Años de convivencia/).fill(String(input.beneficiarios[0].anios_convivencia))

  const pending = calculation(page)
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(activityResult.value)
  const result = page.getByRole('region', { name: 'Total de pensiones' })
  await expect(result).toContainText('$ 1.119.141,81')
  await expect(result).toContainText('$ 2.283.962,89')
  await expect(result).not.toContainText('Meses computados')
})
