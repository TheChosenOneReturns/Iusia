import { expect, type Page } from './fixtures'
import dos from '../../../contracts/ejemplos/haber-inicial-dos-promedios.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/** Un promedio en dependencia y otro de autónomo (T-218). Lo usan `dosPromedios.spec.ts` (Prism) y la integración. */
export const input = dos.value

export async function subirServicios(page: Page) {
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...input.servicios.map(({ desde, hasta, tipo }) => [desde, hasta, tipo, 'sí'].join(';'))].join('\n')),
  })
}

export async function calcularConDosPromedios(page: Page) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await subirServicios(page)
  await expect(page.getByRole('group', { name: 'Servicio 2', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio en dependencia/).fill('3567017')
  const autonomo = page.getByLabel(/^Promedio de autónomo/)
  await autonomo.fill('-1')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(autonomo).toHaveAttribute('aria-invalid', 'true')
  await autonomo.fill('1411159,49')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByText('Simulación · $ 3.567.017,00 en dependencia y $ 1.411.159,49 como autónomo')).toBeVisible()

  const esperando = page.waitForResponse((response) => response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const respuesta = await esperando
  expect(respuesta.request().postDataJSON()).toEqual({
    ...input, criterio_actualizacion: 'oficial', servicios: input.servicios.map((servicio) => ({ ...servicio, con_aportes: true })),
  })
  return respuesta
}

export async function verResultado(page: Page) {
  await expect(page.locator('.result-primary .result-total')).toHaveText('$ 2.171.269,74')
  const ficha = page.getByRole('region', { name: 'Ficha del caso' })
  await expect(ficha).toContainText('$ 3.567.017,00')
  await expect(ficha).toContainText('Es el de dependencia; el de autónomo es $ 1.411.159,49')
  await expect(page.getByText('Del promedio en dependencia')).toBeVisible()
}
