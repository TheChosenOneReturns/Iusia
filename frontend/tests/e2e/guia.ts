import { expect, type Page } from './fixtures'
import { enVivo, porPantalla } from '../../src/features/guia/recorridos'

/** La tarjeta de la guía. No es la única ventana posible: se la busca por su clase. */
const tarjeta = (page: Page) => page.locator('.guia-tarjeta')

export async function abrirGuia(page: Page, opcion: string | RegExp) {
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
export async function recorrerElPrimerCaso(page: Page, alProbar?: () => Promise<void>) {
  await page.goto('/inicio')
  await abrirGuia(page, /Recorrer un caso completo/)
  const pasos = [
    'Se empieza por la Historia Laboral', 'Quién es y cuándo dejó de trabajar', 'Los trabajos, con sus fechas',
    'Los sueldos, o un promedio', 'Revisá y calculá', 'Primero, la conclusión', 'Cambiá un dato y mirá', 'Cada número se puede defender',
    'El respaldo, por partes', '¿Y después?', 'El caso, siempre a mano', 'Entregalo',
  ]
  for (const [indice, titulo] of pasos.entries()) {
    await esperarPaso(page, titulo)
    await expect(tarjeta(page)).toContainText(`${indice + 1} de ${pasos.length}`)
    await esperarSinTapar(page)
    // La barra del caso no queda encima de lo iluminado, salvo en el paso que la muestra.
    await expect(page.locator('.case-bar')).toHaveCSS('opacity', titulo === 'El caso, siempre a mano' ? '1' : '0')
    if (titulo === 'Cambiá un dato y mirá') {
      // La pluma cambia un dato; la persona puede cambiar otro.
      await expect(tarjeta(page).getByRole('button', { name: 'Doble sueldo' })).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 })
      await tarjeta(page).getByRole('button', { name: '10 años menos' }).click()
      await expect(tarjeta(page).getByRole('group', { name: 'Dato que cambia' })).toHaveAttribute('aria-busy', 'false')
      await alProbar?.()
    }
    if (titulo === 'Cada número se puede defender') {
      // El fundamento se abre de verdad, sin bloquear la tarjeta, y se cierra al seguir.
      const fundamento = page.getByRole('dialog', { name: /^Fundamento/ })
      await expect(fundamento).toBeVisible({ timeout: 15_000 })
      await expect(fundamento).toContainText('$ 1.253.182,22')
      await expect.poll(() => page.locator('.guia-luz').evaluate((luz) => luz.getBoundingClientRect().width)).toBeGreaterThan(500)
      await esperarSinTapar(page)
    } else await expect(page.locator('dialog')).toHaveCount(0)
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

/** Las que se muestran con datos de ejemplo. Los índices son públicos: no cargan ni sacan nada. */
export const queFuncionan = Object.keys(enVivo).filter((ruta) => enVivo[ruta].ejemplo)

/** Las que llevan un identificador, con uno de la demostración. */
const conId: Record<string, string> = {
  '/casos/:id': '/casos/caso-calculado', '/casos/:id/entregas/:entrega': '/casos/caso-desactualizado/entregas/entrega-01', '/clientes/:id': '/clientes/cliente-01',
}

/** La herramienta con datos de ejemplo: la pluma los carga, se calcula de verdad y al final se van. */
export async function verFuncionando(page: Page, ruta: string) {
  await page.goto(ruta)
  await abrirGuia(page, /Cómo se usa esta pantalla/)
  const titulo = tarjeta(page).getByRole('heading')
  const vistos: string[] = []
  for (;;) {
    await expect(titulo).toBeVisible({ timeout: 20_000 })
    const actual = await titulo.innerText()
    if (actual === 'Así funciona') break
    expect(vistos).not.toContain(actual)
    vistos.push(actual)
    await esperarLuz(page)
    await tarjeta(page).locator('.guia-pie .boton-principal').click()
    await expect(titulo).not.toHaveText(actual)
  }
  expect(vistos).toEqual(expect.arrayContaining(enVivo[ruta].pasos.filter(({ opcional }) => !opcional).map((paso) => paso.titulo)))
  await expect(page.getByText('Caso de ejemplo', { exact: true }).first()).toBeVisible()
  // El haber sale de la carga: con lo propio, se empieza por ahí.
  const desdeLaCarga = ruta === '/haber-inicial'
  await tarjeta(page).getByRole('button', { name: desdeLaCarga ? 'Empezar un caso mío' : 'Usarla con lo mío' }).click()
  await expect(tarjeta(page)).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`${desdeLaCarga ? '/caso' : ruta}$`))
  await expect(page.getByText('Caso de ejemplo', { exact: true })).toHaveCount(0)
}

/** «Cómo se usa esta pantalla», con algo propio cargado: cada paso obligatorio encuentra lo que señala. */
export async function recorrerLaPantalla(page: Page, ruta: string) {
  const { conCaso, pasos } = porPantalla[ruta]
  if (ruta in enVivo) {
    // Con un dato propio, la guía no escribe: solo señala.
    await page.goto('/calculadoras')
    await page.locator('#calc-monto-0').fill('4567')
    if (ruta !== '/calculadoras') await page.getByRole('navigation', { name: 'Principal' }).locator(`a[href="${ruta}"]`).click()
  } else await page.goto(conId[ruta] ?? ruta)
  await expect(page).toHaveURL(new RegExp(`${conId[ruta] ?? ruta}$`))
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
    // Si los que faltan son opcionales y no están, el recorrido termina ahí. Mientras los busca, todavía no los muestra.
    await expect.poll(async () => await page.locator('.guia').count() === 0
      || (await page.locator('.guia[data-busqueda="encontrado"] .guia-tarjeta').getByRole('heading').allInnerTexts()).some((actual) => actual !== vistos.at(-1)),
    { timeout: 15_000 }).toBe(true)
    if (!await tarjeta(page).count()) break
  }
  await expect(tarjeta(page)).toHaveCount(0)
  const obligatorios = pasos.filter(({ opcional }) => !opcional).map(({ titulo }) => titulo)
  expect(vistos).toEqual(expect.arrayContaining(obligatorios))
}
