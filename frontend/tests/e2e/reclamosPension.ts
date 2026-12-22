import type { Page } from '@playwright/test'
import solicitud from '../../../contracts/ejemplos/pension-simultaneos.solicitud.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/pension-simultaneos.resultado.json' with { type: 'json' }
import { expect } from './fixtures'
import { archivoDePlanilla } from './planilla'

/**
 * T-162: la pensión de un causante con dos empleos y aportes como autónomo, el caso de «Lohle». El mismo recorrido corre
 * contra Prism y contra FastAPI: los dos devuelven el ejemplo dorado del contrato.
 */
export async function pensionConDosTrabajos(page: Page) {
  const entrada = solicitud.value
  await page.goto('/pension')
  await page.getByRole('form', { name: 'Datos de la pensión' }).getByLabel(/^Período de alta/).fill(entrada.periodo_alta)
  await page.getByLabel(/^Fecha de fallecimiento/).fill(entrada.fecha_fallecimiento)
  await page.getByLabel(/^Situación del causante/).selectOption('en_actividad')
  await page.getByLabel(/^Condición del aportante/).selectOption(entrada.causante.condicion_aportante)
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
    name: 'remuneraciones-ficticias.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto;tipo', ...entrada.causante.remuneraciones.map(({ periodo, monto, tipo }) => [periodo, monto, tipo].join(';'))].join('\n')),
  })
  await page.getByLabel(/^Vínculo/).selectOption('conviviente')
  await page.getByLabel(/^Identificador/).fill(entrada.beneficiarios[0].etiqueta)
  await page.getByLabel(/^Años de convivencia/).fill(String(entrada.beneficiarios[0].anios_convivencia))

  const respuesta = page.waitForResponse((r) => r.url().endsWith('/v1/pension') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const recibida = await respuesta
  // Cada trabajo de un mismo mes viaja por separado: sin eso, el reclamo no se podría calcular.
  expect(recibida.request().postDataJSON().causante.remuneraciones).toHaveLength(entrada.causante.remuneraciones.length)
  expect(await recibida.json()).toEqual(resultado.value)

  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText('$ 2.331.190,62')
  const reclamos = page.getByRole('region', { name: 'Reclamos posibles' })
  await expect(reclamos.getByRole('article')).toHaveCount(2)
  await expect(reclamos.getByRole('article', { name: 'Sin el tope a la suma de trabajos simultáneos' })).toContainText('$ 2.964.499,90')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}
