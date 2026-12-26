import solicitud from '../../../contracts/ejemplos/comparativo-tope.solicitud.json' with { type: 'json' }
import liquidacion from '../../../contracts/ejemplos/liquidacion-tope.solicitud.json' with { type: 'json' }
import { expect, type Page } from './fixtures'
import { verEscenario } from './vistas'

/** Abre el caso con dos trabajos a la vez (contrato T-195) y compara sus alternativas con las fechas del ejemplo. */
export async function compararConTope(page: Page) {
  await page.goto('/inicio')
  const selector = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Abrir solicitud/ }).click()
  await (await selector).setFiles({
    name: 'dos-trabajos.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await page.waitForURL('**/haber-inicial')
  await page.locator('html:not([data-nav-direction])').waitFor()
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.locator('#comparativo-reclamo').fill(solicitud.value.fecha_reclamo)
  await page.locator('#comparativo-liquidacion').fill(solicitud.value.fecha_liquidacion)
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('table', { name: 'Topes y quitas' })).toBeVisible()
}

/** Las cifras del ejemplo dorado: las dan Prism y FastAPI. */
export async function revisarQuitas(page: Page) {
  const tabla = page.getByRole('table', { name: 'Topes y quitas' })
  const fila = (nombre: string) => tabla.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nombre, exact: true }) })
  await expect(fila('Cálculo legal')).toContainText('7,00 %')
  await expect(fila('Cálculo legal')).toContainText('Ninguno')
  await expect(fila('Ley 27.426 en 2020')).toContainText('06/2024, $ 199.966,43')
  await expect(fila('Ley 27.426 en 2020')).toContainText('33 meses, ninguno llega al 15 %')
  await expect(fila('Sin tope del haber máximo')).toContainText('15,01 %')
  await expect(fila('Sin tope del haber máximo')).toContainText('Haber máximo, invalidado')
}

/** De una alternativa del comparativo al mes de mayor quita, ya en Liquidación. */
export async function abrirElMesDeMayorQuita(page: Page) {
  const detalle = await verEscenario(page, 'Ley 27.426 en 2020')
  await detalle.getByRole('button', { name: 'Los topes', exact: true }).click()
  await expect(detalle.getByRole('table', { name: /Topes que cambian/ })).toContainText('$ 110.816,49')
  await expect(detalle.getByText('Los otros 4 topes no bajan el haber inicial')).toBeVisible()
  await expect(detalle.getByText(/lo fija el haber máximo/)).toBeVisible()
  await detalle.getByRole('link', { name: 'Liquidar y abrir 06/2024' }).click()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('103064.23')
}

export const liquidacionConTope = liquidacion.value
