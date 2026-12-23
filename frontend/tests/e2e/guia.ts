import { expect, type Page } from './fixtures'
import { porPantalla } from '../../src/features/guia/recorridos'

/** La tarjeta de la guía. No es la única ventana posible: se la busca por su clase. */
const tarjeta = (page: Page) => page.locator('.guia-tarjeta')

async function abrirGuia(page: Page, opcion: string | RegExp) {
  await page.getByRole('button', { name: 'Guía', exact: true }).click()
  await page.getByRole('group', { name: 'Guía de Iusia' }).getByRole('button', { name: opcion }).click()
}

/** Lo que se señala se ve: la luz tiene un tamaño y está dentro de la ventana. */
export async function esperarLuz(page: Page) {
  await expect(page.locator('.guia[data-iluminado][data-busqueda="encontrado"]')).toHaveCount(1, { timeout: 25_000 })
  await expect.poll(() => page.locator('.guia-luz').evaluate((luz) => {
    const { top, left, bottom, right, width, height } = luz.getBoundingClientRect()
    return width > 24 && height > 24 && top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth
  })).toBe(true)
}

/** El paso está a la vista: con su título, con algo iluminado y con el foco en la tarjeta. */
async function esperarPaso(page: Page, titulo: string) {
  await expect(tarjeta(page).getByRole('heading', { name: titulo })).toBeFocused({ timeout: 25_000 })
  await expect(page.locator('.guia[data-iluminado]')).toHaveCount(1)
}

/** La tarjeta entra en la ventana y no tapa lo que señala. */
async function esperarSinTapar(page: Page) {
  await expect.poll(async () => page.evaluate(() => {
    const t = document.querySelector('.guia-tarjeta')!.getBoundingClientRect()
    const l = document.querySelector('.guia-luz')!.getBoundingClientRect()
    const dentro = t.top >= 0 && t.left >= 0 && t.bottom <= innerHeight && t.right <= innerWidth
    const tapa = t.left < l.right && t.right > l.left && t.top < l.bottom && t.bottom > l.top
    return { dentro, tapa }
  })).toEqual({ dentro: true, tapa: false })
}

/** El caso de ejemplo entero, de la carga a la entrega, tocando solo la guía. */
export async function recorrerElPrimerCaso(page: Page) {
  await page.goto('/inicio')
  await abrirGuia(page, /Recorrer un caso completo/)
  const pasos = [
    'Se empieza por la Historia Laboral', 'Quién es y cuándo dejó de trabajar', 'Los trabajos, con sus fechas',
    'Los sueldos, o un promedio', 'Revisá y calculá', 'Primero, la conclusión', 'Cada número se puede defender',
    'El respaldo, por partes', '¿Y después?', 'El caso, siempre a mano', 'Entregalo',
  ]
  for (const [indice, titulo] of pasos.entries()) {
    await esperarPaso(page, titulo)
    await expect(tarjeta(page)).toContainText(`${indice + 1} de ${pasos.length}`)
    await esperarSinTapar(page)
    // La barra del caso no queda encima de lo iluminado, salvo en el paso que la muestra.
    await expect(page.locator('.case-bar')).toHaveCSS('opacity', titulo === 'El caso, siempre a mano' ? '1' : '0')
    await tarjeta(page).getByRole('button', { name: titulo === 'Revisá y calculá' ? 'Calcular' : 'Siguiente' }).click()
  }
  await expect(page).toHaveURL(/\/haber-inicial$/)
  await expect(page.locator('#haber-veredicto')).toContainText('$ 1.253.182,22')
  // El ejemplo no se guarda, y se dice.
  await expect(page.getByText('Caso de ejemplo: no se guarda')).toBeVisible()

  await expect(tarjeta(page).getByRole('heading', { name: 'Listo: ya hiciste el recorrido completo' })).toBeFocused()
  await tarjeta(page).getByRole('button', { name: 'Empezar un caso mío' }).click()
  await expect(page).toHaveURL(/\/caso$/)
  await expect(tarjeta(page)).toHaveCount(0)
  await expect(page.getByLabel('Fecha de nacimiento')).toHaveValue('')
}

export const pantallas = Object.keys(porPantalla)

/** «Cómo se usa esta pantalla»: cada paso obligatorio encuentra lo que señala. */
export async function recorrerLaPantalla(page: Page, ruta: string) {
  const { conCaso, pasos } = porPantalla[ruta]
  await page.goto(ruta)
  await abrirGuia(page, /Cómo se usa esta pantalla/)
  if (conCaso) await tarjeta(page).getByRole('button', { name: 'Usar el caso de ejemplo' }).click()

  const vistos: string[] = []
  // Los opcionales pueden faltar: la guía los saltea sola.
  for (let vuelta = 0; vuelta < pasos.length; vuelta += 1) {
    const titulo = tarjeta(page).getByRole('heading')
    // La primera vez, el servidor de desarrollo compila la guía recién ahora.
    await expect(titulo).toBeVisible({ timeout: vuelta === 0 ? 20_000 : 5000 })
    await esperarLuz(page)
    vistos.push(await titulo.innerText())
    const ultimo = tarjeta(page).getByRole('button', { name: 'Entendido' })
    if (await ultimo.count()) {
      await ultimo.click()
      break
    }
    await tarjeta(page).getByRole('button', { name: 'Siguiente' }).click()
    await expect(titulo).not.toHaveText(vistos.at(-1)!)
  }
  await expect(tarjeta(page)).toHaveCount(0)
  const obligatorios = pasos.filter(({ opcional }) => !opcional).map(({ titulo }) => titulo)
  expect(vistos).toEqual(expect.arrayContaining(obligatorios))
}
