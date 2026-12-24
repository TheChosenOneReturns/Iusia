import { expect, type Page } from './fixtures'
import haberRequest from '../../../contracts/ejemplos/haber-inicial-otra-prestacion.solicitud.json' with { type: 'json' }
import retiroRequest from '../../../contracts/ejemplos/retiro-invalidez-bono.solicitud.json' with { type: 'json' }
import pensionRequest from '../../../contracts/ejemplos/pension-bono.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-53 (#173) con las solicitudes de los ejemplos de T-44. Los usan `garantias.spec.ts` (Prism)
 * y `garantias.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
const calculation = (page: Page, path: string) => page.waitForResponse((response) =>
  response.url().endsWith(path) && response.request().method() === 'POST',
)

export async function calculateInitialWithOtherBenefit(page: Page) {
  const input = haberRequest.value
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByText('Otras jubilaciones, pensiones o retiros', { exact: true }).click()
  await expect(page.getByText(/Puede afectar la evaluación de la PUAM/)).toBeVisible()
  await page.getByLabel(/^Otras prestaciones que cobra/).fill('-30000')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByLabel(/^Otras prestaciones que cobra/)).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel(/^Otras prestaciones que cobra/).fill('30000')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...input.servicios.map(({ desde, hasta, tipo }) => [desde, hasta, tipo, 'sí'].join(';'))].join('\n')),
  })
  await expect(page.getByRole('group', { name: 'Servicio 1', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(input.promedio_actualizado)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByText('Otras prestaciones declaradas para el bono y la evaluación de la PUAM')).toBeVisible()

  const waiting = calculation(page, '/v1/haber-inicial')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  // El asistente suma el criterio y los aportes, que el ejemplo deja en su valor por defecto.
  expect(response.request().postDataJSON()).toEqual({
    ...input, criterio_actualizacion: 'oficial', servicios: input.servicios.map((service) => ({ ...service, con_aportes: true })),
  })
  return response
}

export async function expectInitialGuarantees(page: Page) {
  const section = page.getByRole('region', { name: 'Cobro del mes de alta' })
  const supplement = section.getByRole('row', { name: /Suplemento del 82 % del SMVM/ })
  await expect(supplement).toContainText('Vía de acceso: requisitos cumplidos con aportes')
  await expect(supplement).toContainText('$ 0,00')
  const bonus = section.getByRole('row', { name: /Bono previsional/ })
  await expect(bonus).toContainText('Haber considerado para el bono: $ 474.158,46')
  await expect(bonus).toContainText('$ 40.000,00')
  await expect(section.getByRole('row', { name: /Total del mes/ })).toContainText('$ 484.158,46')
}

export async function calculateRetiroWithOtherBenefit(page: Page) {
  const input = retiroRequest.value
  await page.goto('/retiro-invalidez')
  const form = page.getByRole('form', { name: 'Datos del retiro' })
  await form.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await form.getByLabel(/^Fecha de invalidez/).fill(input.fecha_invalidez)
  await form.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await form.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await form.getByLabel(/^Incapacidad dictaminada/).fill(input.porcentaje_incapacidad)
  await form.getByRole('button', { name: 'Continuar' }).click()
  await form.getByLabel(/^Condición del aportante/).selectOption(input.condicion_aportante)
  await form.getByLabel('Simular con ingreso base informado').check()
  await form.getByLabel(/^Ingreso base informado/).fill(input.ingreso_base)
  await form.getByText('Cobra otras jubilaciones o pensiones').click()
  await form.getByLabel(/^Otras prestaciones que cobra/).fill('317256,04')

  const waiting = calculation(page, '/v1/retiro-invalidez')
  await page.getByRole('button', { name: 'Calcular retiro' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(input)
  return response
}

export async function expectRetiroGuarantees(page: Page) {
  const result = page.getByRole('region', { name: 'Haber del retiro por invalidez' })
  const section = result.getByRole('region', { name: 'Cobro del mes de alta' })
  await expect(section.getByRole('row', { name: /Haber del retiro/ })).toContainText('$ 444.158,46')
  await expect(section).not.toContainText('Vía de acceso')
  const bonus = section.getByRole('row', { name: /Bono previsional/ })
  await expect(bonus).toContainText('Haber considerado para el bono: $ 761.414,50')
  await expect(bonus.getByRole('cell')).toHaveText('$ 0,00')
  await expect(section.getByRole('row', { name: /Total del mes/ })).toContainText('$ 444.158,46')
}

export async function calculatePensionWithBonus(page: Page) {
  const input = pensionRequest.value
  await page.goto('/pension')
  const option = page.getByRole('checkbox', { name: 'Accedió a la jubilación sin moratoria' })
  await page.getByLabel(/^Situación del causante/).selectOption('en_actividad')
  await expect(option).toHaveCount(0)
  await page.getByLabel(/^Situación del causante/).selectOption('jubilado')
  await option.check()
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de fallecimiento/).fill(input.fecha_fallecimiento)
  await page.getByLabel(/^Haber al fallecimiento/).fill(input.causante.haber)
  const first = page.getByRole('group', { name: 'Beneficiario 1' })
  await first.getByLabel(/^Vínculo/).selectOption('conyuge')
  await first.getByLabel(/^Identificador/).fill('Cónyuge')
  await page.getByRole('button', { name: 'Agregar beneficiario' }).click()
  const second = page.getByRole('group', { name: 'Beneficiario 2' })
  await second.getByLabel(/^Identificador/).fill('Hijo')
  await second.getByLabel(/^Fecha de nacimiento/).fill('2014-06-01')

  const waiting = calculation(page, '/v1/pension')
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(input)
  return response
}

export async function expectPensionGuarantees(page: Page) {
  const section = page.getByRole('region', { name: 'Cobro del mes de alta' })
  await expect(section.getByRole('row', { name: /Pensión del grupo/ })).toContainText('$ 490.000,00')
  await expect(section.getByRole('row', { name: /Bono previsional/ })).toContainText('$ 24.158,46')
  await expect(section.getByRole('row', { name: /Total del mes/ })).toContainText('$ 514.158,46')
  await page.getByText('Ver las partes en una tabla, con su fórmula').click()
  const table = page.getByRole('table', { name: 'Importe y derecho por beneficiario' })
  await expect(table.getByRole('row', { name: /^Cónyuge/ })).toContainText('$ 17.256,04')
  await expect(table.getByRole('row', { name: /^Hijo/ })).toContainText('$ 6.902,42')
}
