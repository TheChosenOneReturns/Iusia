import { expect, type Page } from './fixtures'
import plainRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675.solicitud.json' with { type: 'json' }
import childrenRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675-hijos.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-135 (#381) con las solicitudes de los ejemplos de T-133. Los usan `ley27675.spec.ts` (Prism) y
 * `ley27675.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Example = Omit<typeof plainRequest.value, 'afiliado'> & {
  afiliado: { sexo: string; fecha_nacimiento: string; hijos?: { nacidos: number } }
}

export const lawExamples: Record<'plain' | 'children', Example> = { plain: plainRequest.value, children: childrenRequest.value }

export async function calculateLaw(page: Page, input: Example) {
  await page.goto('/caso')
  await page.getByRole('combobox', { name: /^Prestación/ }).selectOption({ label: 'Jubilación especial (Ley 27.675)' })
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Fecha de la solicitud/).fill(input.fecha_solicitud)
  await page.getByLabel(/^Fecha del diagnóstico/).fill(input.fecha_diagnostico)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  if (input.afiliado.hijos) {
    await page.getByText('Tareas de cuidado (hijos)').click()
    await page.getByLabel(/^Hijos nacidos con vida/).fill(String(input.afiliado.hijos.nacidos))
  }
  await page.getByRole('button', { name: 'Continuar' }).click()

  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...input.servicios.map(({ desde, hasta, tipo, con_aportes }) =>
      [desde, hasta, tipo, con_aportes ? 'sí' : 'no'].join(';'))].join('\n')),
  })
  await expect(page.getByRole('group', { name: `Servicio ${input.servicios.length}`, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(input.promedio_actualizado.replace(/\.00$/, ''))
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByText('Fecha del diagnóstico', { exact: true })).toBeVisible()

  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(input)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toBeVisible()
  return response
}

/** Los tres requisitos del art. 25 y el haber, como vienen de la API. */
export async function expectLaw(page: Page, amount: string, years: string) {
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText(amount)
  const requirements = page.getByRole('region', { name: 'Requisitos', exact: true })
  await expect(requirements).toContainText('Antigüedad del diagnóstico')
  await expect(requirements).toContainText(years)
  await expect(requirements).not.toContainText('No cumple')
}
