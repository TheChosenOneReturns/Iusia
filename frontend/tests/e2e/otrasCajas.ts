import { expect, type Page } from './fixtures'

type Service = { desde: string; hasta: string; tipo: string; caja?: string; caja_nombre?: string }
export interface CaseInput {
  periodo_alta: string; fecha_cese: string; promedio_actualizado: string
  afiliado: { sexo: string; fecha_nacimiento: string }; servicios: Service[]
}

/** T-174: carga los servicios, dice en qué caja fue cada uno y calcula. Datos ficticios. */
export async function calculateWithFunds(page: Page, example: CaseInput) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(example.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(example.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(example.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(example.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()
  for (const [index, service] of example.servicios.entries()) {
    await page.getByRole('button', { name: 'Agregar servicio' }).click()
    const row = page.getByRole('group', { name: `Servicio ${index + 1}`, exact: true })
    await row.getByLabel(/^Servicio desde/).fill(service.desde)
    await row.getByLabel(/^Servicio hasta/).fill(service.hasta)
    await row.getByLabel('Con aportes').check()
    if (service.caja) {
      await row.getByLabel('Caja', { exact: true }).selectOption(service.caja)
      await row.getByLabel(/^Nombre de la caja/).fill(service.caja_nombre ?? '')
    }
  }
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(example.promedio_actualizado)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  const sent = response.request().postDataJSON()
  expect(sent.servicios).toEqual(example.servicios.map((service) => ({ ...service, con_aportes: true })))
  return response
}

export const verdict = (page: Page) => page.getByRole('region', { name: 'Haber inicial bruto informado' })
export const funds = (page: Page) => page.getByRole('region', { name: 'Servicios en más de una caja' })
