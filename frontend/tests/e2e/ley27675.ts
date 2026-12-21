import { expect, type Page } from './fixtures'
import plainRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675.solicitud.json' with { type: 'json' }
import childrenRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675-hijos.solicitud.json' with { type: 'json' }
import teacherRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675-docente.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-135 (#381) con las solicitudes de los ejemplos de T-133. Los usan `ley27675.spec.ts` (Prism) y
 * `ley27675.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Example = Omit<typeof plainRequest.value, 'afiliado'> & {
  afiliado: { sexo: string; fecha_nacimiento: string; hijos?: { nacidos: number } }
  regimen?: string
  regimen_especial?: { remuneracion_cargo: string; anios_servicios_regimen: number; anios_frente_a_alumnos: number }
}

/**
 * El ejemplo del docente (T-178) marca el servicio del régimen; la carga lo manda con los años del régimen, que la API
 * cuenta igual: la respuesta es la misma.
 */
const { servicios: [teacherService], regimen_especial: { remuneracion_cargo }, ...teacher } = teacherRequest.value
export const lawExamples: Record<'plain' | 'children' | 'teacher', Example> = {
  plain: plainRequest.value,
  children: childrenRequest.value,
  teacher: {
    ...teacher,
    servicios: [{ desde: teacherService.desde, hasta: teacherService.hasta, tipo: teacherService.tipo, con_aportes: true }],
    regimen_especial: { remuneracion_cargo, anios_servicios_regimen: 26, anios_frente_a_alumnos: 26 },
  },
}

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
  if (input.regimen && input.regimen_especial) {
    await page.getByText('Régimen de jubilación').click()
    await page.getByRole('combobox', { name: 'Régimen', exact: true }).selectOption(input.regimen)
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByRole('heading', { name: 'Régimen', exact: true })).toBeVisible()
    await page.getByLabel(/^Años de servicios en el régimen/).fill(String(input.regimen_especial.anios_servicios_regimen))
    await page.getByLabel(/^Años frente a alumnos/).fill(String(input.regimen_especial.anios_frente_a_alumnos))
    await page.getByLabel(/^Remuneración del cargo al cese/).fill(input.regimen_especial.remuneracion_cargo.replace(/\.00$/, ''))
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
