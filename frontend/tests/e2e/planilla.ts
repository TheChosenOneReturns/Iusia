import type { Page } from '@playwright/test'

/**
 * El campo de archivo de «Desde una planilla» (T-66). Va plegado: se abre si hace falta, sin cerrarlo si ya estaba
 * abierto, como lo haría una persona.
 */
export async function archivoDePlanilla(page: Page, que: 'servicios' | 'remuneraciones' | 'haberes') {
  const planilla = page.locator('details.planilla')
  if (!(await planilla.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await planilla.locator('summary').click()
  }
  return page.getByLabel(`Elegir un archivo CSV de ${que}`)
}
