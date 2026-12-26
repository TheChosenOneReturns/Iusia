import type { Locator, Page } from './fixtures'

/** «Tabla» en el lugar del gráfico (§21.1bu). */
export const verLaTabla = (page: Page | Locator, rotulo: string) =>
  page.getByRole('group', { name: rotulo, exact: true }).getByRole('button', { name: 'Tabla', exact: true }).click()

/** Elige un escenario del comparativo y devuelve su detalle. */
export async function verEscenario(page: Page, nombre: string) {
  const elegir = page.getByRole('group', { name: 'Escenario', exact: true }).getByRole('button', { name: nombre, exact: true })
  await page.getByRole('article', { name: nombre, exact: true, includeHidden: true }).waitFor({ state: 'attached' })
  // Con un solo escenario no hay entre qué elegir.
  if (await elegir.count()) await elegir.click()
  return page.getByRole('article', { name: nombre, exact: true })
}
