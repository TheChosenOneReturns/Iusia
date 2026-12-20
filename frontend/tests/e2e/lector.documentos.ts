import { expect, test, type Browser, type Page } from '@playwright/test'
import metodos from '../../../contracts/ejemplos/metodos-ingreso.json' with { type: 'json' }
import montos from '../../../contracts/ejemplos/montos-2026-11.json' with { type: 'json' }
import salud from '../../../contracts/ejemplos/salud.json' with { type: 'json' }
import sesion from '../../../contracts/ejemplos/sesion.json' with { type: 'json' }
import { historiaFicticia } from '../unit/historiaFicticia'

/**
 * E2-01 con el lector de verdad (PDF.js y OCR): los archivos se generan en el momento, con datos ficticios. Cualquier
 * pedido fuera de las lecturas del inicio hace fallar la prueba: el original no tiene que salir del navegador.
 */
const lecturas: Record<string, unknown> = {
  '/v1/sesion': sesion.value, '/v1/cuentas/metodos': metodos.value, '/v1/salud': salud.value, '/v1/montos/2026-11': montos.value,
  // «Retomar el caso» busca al llegar si hay uno reciente.
  '/v1/casos': { casos: [], siguiente: null },
}
const HOJA = { ancho: 1100, alto: 1240 }

type Archivo = { name: string; mimeType: string; buffer: Buffer }
/** Dónde quedó el renglón de junio de 2026, en fracciones de la hoja: contra esto se compara el resaltado. */
type Renglon = { arriba: number; izquierda: number }

async function generar(browser: Browser) {
  // Al doble: letras de unos 25 píxeles, como en una foto de una hoja con el teléfono.
  const page = await browser.newPage({ viewport: { width: HOJA.ancho, height: HOJA.alto }, deviceScaleFactor: 2 })
  const filas = historiaFicticia()
  const html = (giro = 0) => `<style>*{margin:0}section{width:${HOJA.ancho}px;height:${HOJA.alto}px;padding:40px;box-sizing:border-box;break-after:page;background:white}
    div{font:600 15px/24px "Courier New",monospace;white-space:pre}body{${giro ? `width:${HOJA.alto}px;height:${HOJA.ancho}px;overflow:hidden` : ''}}
    .g90{transform-origin:0 0;transform:translateX(${HOJA.alto}px) rotate(90deg)}.g180{transform:rotate(180deg)}</style>`
  const seccion = (n: number, clase = '') => `<section class="${clase}">${filas.filter((f) => f.page === n).map((f) => `<div>${f.text}</div>`).join('')}</section>`

  await page.setContent(html() + [1, 2, 3].map((n) => seccion(n)).join(''))
  const pdf: Archivo = { name: 'completa.pdf', mimeType: 'application/pdf', buffer: await page.pdf({ width: `${HOJA.ancho}px`, height: `${HOJA.alto}px` }) }
  await page.setContent(html() + seccion(2))
  const renglon = await page.evaluate(([ancho, alto]) => {
    const fila = [...document.querySelectorAll('div')].find((d) => /06\/2026/.test(d.textContent ?? ''))!
    const rango = document.createRange()
    rango.selectNodeContents(fila)
    const caja = rango.getBoundingClientRect()
    return { arriba: (caja.top + caja.height / 2) / alto, izquierda: caja.left / ancho }
  }, [HOJA.ancho, HOJA.alto] as const) as Renglon
  const derecha: Archivo = { name: 'derecha.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: HOJA.ancho, height: HOJA.alto } }) }
  await page.setContent(html() + seccion(2, 'g180'))
  const invertida: Archivo = { name: 'invertida.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: HOJA.ancho, height: HOJA.alto } }) }
  await page.setViewportSize({ width: HOJA.alto, height: HOJA.ancho })
  await page.setContent(html(90) + seccion(2, 'g90'))
  const deCostado: Archivo = { name: 'de-costado.png', mimeType: 'image/png', buffer: await page.screenshot({ clip: { x: 0, y: 0, width: HOJA.alto, height: HOJA.ancho } }) }
  await page.close()
  return { pdf, derecha, invertida, deCostado, renglon }
}

let archivos: Awaited<ReturnType<typeof generar>>
test.beforeAll(async ({ browser }) => { archivos = await generar(browser) })

const inesperados: string[] = []
test.beforeEach(async ({ page, context, baseURL }) => {
  inesperados.length = 0
  await context.route('**/*', async (route) => {
    const pedido = route.request()
    const url = new URL(pedido.url())
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
    if (url.origin === baseURL && pedido.method() === 'GET') {
      if (!url.pathname.startsWith('/v1/')) return route.continue()
      if (url.pathname in lecturas) return route.fulfill({ json: lecturas[url.pathname] })
    }
    inesperados.push(`${pedido.method()} ${url.origin === baseURL ? url.pathname : url.origin}`)
    await route.abort()
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/caso')
})
test.afterEach(() => expect(inesperados).toEqual([]))

const elegir = (page: Page, archivo: Archivo) => page.getByLabel('Elegir el archivo').setInputFiles(archivo)
const dialogo = (page: Page) => page.getByRole('dialog')

/** Abre junio de 2026 en el original y comprueba que el resaltado cae sobre su renglón. */
async function verJunio(page: Page, pagina: RegExp) {
  await dialogo(page).getByRole('tab', { name: /Remuneraciones/ }).click()
  await dialogo(page).getByRole('button', { name: /^Ver en el original: 06\/2026/ }).first().click()
  const marca = dialogo(page).locator('.visor-marca')
  await expect(marca).toHaveCount(1)
  await expect(dialogo(page).getByText(pagina)).toBeVisible()
  await expect(dialogo(page).locator('.visor-renglon')).toContainText('06/2026')
  const { arriba, izquierda, alto } = await marca.evaluate((elemento) => {
    const hoja = elemento.parentElement!.getBoundingClientRect()
    const caja = elemento.getBoundingClientRect()
    // Sin el aire ni el borde del marco, que en una hoja chica pesan más que el renglón.
    const estilo = getComputedStyle(elemento)
    const marco = parseFloat(estilo.paddingTop) + parseFloat(estilo.borderTopWidth)
    return {
      arriba: (caja.top + caja.height / 2 - hoja.top) / hoja.height,
      izquierda: (caja.left + marco - hoja.left) / hoja.width,
      alto: (caja.height - 2 * marco) / hoja.height,
    }
  })
  // Un solo renglón: los de al lado están a 0,019 de la hoja.
  expect(alto).toBeLessThan(0.03)
  expect(Math.abs(arriba - archivos.renglon.arriba)).toBeLessThan(0.005)
  expect(Math.abs(izquierda - archivos.renglon.izquierda)).toBeLessThan(0.005)
  // La página está dibujada: no es un lienzo en blanco.
  expect(await dialogo(page).locator('.visor-hoja canvas').evaluate((lienzo: HTMLCanvasElement) => {
    const { data } = lienzo.getContext('2d')!.getImageData(0, 0, lienzo.width, lienzo.height)
    let oscuros = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] < 110) oscuros += 1
    return oscuros
  })).toBeGreaterThan(2000)
}

test('PDF de varias páginas: cada dato lleva a su renglón', async ({ page }) => {
  await elegir(page, archivos.pdf)
  await expect(dialogo(page).getByText(/3 páginas · texto digital/)).toBeVisible({ timeout: 20_000 })
  await verJunio(page, /^Página 2 de 3$/)
  await dialogo(page).getByRole('button', { name: 'Agrandar la página' }).click()
  await expect(dialogo(page).locator('.visor-marca')).toBeInViewport()
  await page.screenshot({ path: process.env.CAPTURAS ? `${process.env.CAPTURAS}/visor-1280.png` : test.info().outputPath('visor.png') })
})

test('en el teléfono, el original ocupa la pantalla y se vuelve a los datos', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await elegir(page, archivos.pdf)
  await expect(dialogo(page)).toBeVisible({ timeout: 20_000 })
  // Entre el encabezado y el pie tiene que quedar lugar para los datos, con el botón a la vista.
  expect((await dialogo(page).locator('.historia-dialog-body').boundingBox())!.height).toBeGreaterThan(300)
  await expect(dialogo(page).getByRole('button', { name: 'Agregar al caso' })).toBeInViewport({ ratio: 1 })
  expect(await dialogo(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await verJunio(page, /^Página 2 de 3$/)
  await expect(dialogo(page).getByRole('region', { name: 'Remuneraciones reconocidas' })).toBeHidden()
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/visor-360.png` })
  expect(await dialogo(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await dialogo(page).getByRole('button', { name: 'Volver a los datos' }).click()
  await expect(dialogo(page).getByRole('button', { name: /^Ver en el original: 06\/2026/ }).first()).toBeFocused()
})

for (const [nombre, clave] of [['derecha', 'derecha'], ['de costado', 'deCostado'], ['cabeza abajo', 'invertida']] as const) {
  test(`foto ${nombre}: se lee y se muestra derecha`, async ({ page }) => {
    test.setTimeout(120_000)
    await elegir(page, archivos[clave])
    await expect(dialogo(page).getByText(/1 página · leída en parte con OCR/)).toBeVisible({ timeout: 100_000 })
    await expect(dialogo(page).getByText(/estaba girada: la enderezamos/)).toHaveCount(clave === 'derecha' ? 0 : 1)
    await verJunio(page, /^Página 1 de 1$/)
  })
}

test('archivo dañado: explica, deja reintentar y seguir a mano', async ({ page }) => {
  const roto: Archivo = { ...archivos.pdf, name: 'roto.pdf', buffer: archivos.pdf.buffer.subarray(0, 900) }
  await elegir(page, roto)
  await expect(page.getByRole('alert')).toContainText('El PDF está dañado o incompleto', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Volver a intentar' }).click()
  await expect(page.getByRole('alert')).toContainText('El PDF está dañado o incompleto', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Cargar los datos a mano' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel(/^Fecha de nacimiento/).focus()
  await expect(page.getByLabel(/^Fecha de nacimiento/)).toBeFocused()
})

test('cancelar a mitad de la lectura no deja nada', async ({ page }) => {
  await elegir(page, archivos.derecha)
  await page.getByRole('button', { name: 'Cancelar la lectura' }).click()
  await expect(page.getByText('Lectura cancelada.')).toBeVisible()
  await expect(dialogo(page)).toHaveCount(0)
  // Más que el intervalo de autoguardado: si algo hubiera entrado al caso, saldría un pedido.
  await page.waitForTimeout(1800)
})
