import { expect, type Page } from './fixtures'
import { abrirGuia, esperarLuz } from './guia'

/** Las pantallas cuyo resultado va por partes. */
export const conTablero = ['/haber-inicial', '/derecho', '/encuadre', '/conciliacion', '/retiro-invalidez', '/pension', '/moratoria', '/comparativo', '/liquidacion']

/** El resultado con los datos de ejemplo de la guía, sin la guía encima. */
export async function resultadoDeEjemplo(page: Page, ruta: string) {
  await page.goto(ruta)
  await page.locator('main h1').first().waitFor()
  await abrirGuia(page, /Cómo se usa esta pantalla/)
  const tarjeta = page.locator('.guia-tarjeta')
  const titulo = tarjeta.getByRole('heading')
  for (;;) {
    await expect(titulo).toBeVisible({ timeout: 20_000 })
    const actual = await titulo.innerText()
    if (actual === 'Así funciona') break
    await esperarLuz(page)
    await tarjeta.locator('.guia-pie .boton-principal').click()
    await expect(titulo).not.toHaveText(actual)
  }
  await page.addStyleTag({ content: '.guia, .guia * { visibility: hidden !important; pointer-events: none !important }' })
}

const abiertos = (page: Page) => page.locator('[data-panel]').evaluateAll((paneles) => paneles
  .filter((panel) => panel.getBoundingClientRect().height > 0).map((panel) => (panel as HTMLElement).dataset.panel))

/** Cada ficha abre lo suyo y nada más, sin que la pantalla se pase de ancho; y con «Ver todo junto» están todos. */
export async function recorrerElTablero(page: Page) {
  const barra = page.getByRole('navigation', { name: 'Secciones del informe' })
  await expect(barra).toBeVisible()
  const volver = barra.getByRole('button', { name: 'Fichas', exact: true })
  if (await volver.count()) await volver.click()
  const ids = await barra.locator('[data-ficha]').evaluateAll((fichas) => fichas.map((ficha) => (ficha as HTMLElement).dataset.ficha!))
  expect(ids.length).toBeGreaterThan(1)
  await expect.poll(() => abiertos(page)).toEqual([])
  for (const id of ids) {
    await barra.locator(`[data-ficha="${id}"] > button`).click()
    await expect.poll(() => abiertos(page)).toEqual([id])
    await expect(page.locator(`[data-panel="${id}"]`)).toContainText(/\S{3}.*\S{3}/s)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await barra.getByRole('button', { name: 'Ver todo junto' }).click()
  await expect.poll(() => abiertos(page)).toEqual(ids)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await barra.getByRole('button', { name: 'Volver a las fichas' }).click()
  await expect.poll(() => abiertos(page)).toEqual([])
}
