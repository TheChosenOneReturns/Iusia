import { expect, test, type Page } from '@playwright/test'
import { MODULOS } from '../../src/features/landing/modulos'

/**
 * El sitio público (frontend/sitio/), ya construido. Se construye con PUBLIC_URL_APP=http://localhost:5173 y
 * PUBLIC_URL_API=http://localhost:4010 (playwright.sitio.config.ts).
 */
const APP = 'http://localhost:5173'
const TITULO = 'Cálculo previsional que se defiende número por número'

const PAGINAS = [
  '/',
  '/funciones/',
  ...MODULOS.map(({ slug }) => `/funciones/${slug}/`),
  '/trazabilidad/',
  '/privacidad-y-seguridad/',
  '/preguntas-frecuentes/',
]

async function desborde(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

/** Los errores de la consola y las excepciones de la página, para que ninguna prueba los pase por alto. */
function vigilarErrores(page: Page) {
  const errores: string[] = []
  page.on('pageerror', (error) => errores.push(error.message))
  page.on('console', (mensaje) => { if (mensaje.type() === 'error') errores.push(mensaje.text()) })
  return errores
}

test.describe('cada página', () => {
  for (const ruta of PAGINAS) {
    test(`${ruta}: un h1, descripción, canónica, datos estructurados y sin desborde`, async ({ page }) => {
      const errores = vigilarErrores(page)
      const respuesta = await page.goto(ruta)
      expect(respuesta?.status()).toBe(200)
      await expect(page.locator('html')).toHaveAttribute('lang', 'es-AR')
      await expect(page.locator('h1')).toHaveCount(1)
      const descripcion = await page.locator('meta[name="description"]').getAttribute('content')
      expect(descripcion?.length).toBeGreaterThan(40)
      expect(descripcion!.length).toBeLessThanOrEqual(160)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `http://localhost:4321${ruta}`)
      for (const json of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        expect(() => JSON.parse(json)).not.toThrow()
      }
      for (const ancho of [360, 768, 1280, 1920]) {
        await page.setViewportSize({ width: ancho, height: 900 })
        expect(await desborde(page), `${ruta} a ${ancho} px`).toBeLessThanOrEqual(0)
      }
      expect(errores).toEqual([])
    })
  }
})

test('la portada: el h1, los llamados a la plataforma, la cifra del ejemplo dorado y los datos del servidor', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Iusia · Cálculo previsional argentino con trazabilidad')
  await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible()
  const encabezado = page.getByRole('banner')
  await expect(encabezado.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', `${APP}/crear-cuenta`)
  await expect(encabezado.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', `${APP}/ingresar`)

  // «Ver cómo funciona» baja al recorrido en cuatro pasos.
  await page.getByRole('link', { name: 'Ver cómo funciona' }).click()
  await expect(page).toHaveURL(/#como-funciona$/)
  await expect(page.getByRole('heading', { level: 3, name: 'Cargás el caso' })).toBeVisible()

  // En el sitio, «Trazabilidad» es una página; la cifra de la portada se dicta al entrar en vista.
  await expect(encabezado.getByRole('link', { name: 'Trazabilidad' })).toHaveAttribute('href', '/trazabilidad/')
  await page.locator('#trazabilidad').scrollIntoViewIfNeeded()
  await expect(page.locator('.landing-veredicto .result-total')).toHaveText('$ 1.253.182,22')
  await expect(page.locator('.landing-veredicto .verdict-amount')).not.toHaveAttribute('data-espera', /.*/)
  await page.getByRole('button', { name: /Prestación Básica Universal \(PBU\): \$ 203\.182,22/ }).click()
  await expect(page.locator('.s-ecuacion-detalle')).toContainText('Prestación Básica Universal (PBU)')
  await page.getByText('Ver los 7 pasos').click()
  await expect(page.getByRole('list', { name: 'Pasos del cálculo' }).getByText(/Prestación Básica Universal/)).toBeVisible()

  // Cada billete lleva a la página de su módulo.
  await expect(page.getByRole('link', { name: /Haber inicial/ }).first()).toHaveAttribute('href', '/funciones/haber-inicial/')

  // La versión de los datos sale de /v1/salud, que devuelve Prism.
  const datos = page.getByRole('heading', { name: /Con los datos oficiales/ })
  await datos.scrollIntoViewIfNeeded()
  await expect(page.getByText('Lo que informa el servidor ahora')).toBeVisible()
})

test('la portada imprime cada pieza al entrar en vista; con movimiento reducido, nada espera', async ({ page, browser }) => {
  await page.goto('/')
  await expect(page.locator('.landing')).toHaveAttribute('data-emision', '')
  const ultima = page.locator('.landing-seccion').last()
  await expect(ultima).not.toHaveAttribute('data-impreso', /.*/)
  await ultima.scrollIntoViewIfNeeded()
  // Cada pieza es una isla de React que marca su sección al entrar en vista.
  await expect(ultima).toHaveAttribute('data-impreso')

  const reducido = await browser.newContext({ reducedMotion: 'reduce' })
  const otra = await reducido.newPage()
  await otra.goto('http://localhost:4321/')
  await expect(otra.getByRole('heading', { level: 1, name: TITULO })).toBeVisible()
  await expect(otra.locator('.landing')).not.toHaveAttribute('data-emision', /.*/)
  await reducido.close()
})

test('la página de un módulo muestra el ejemplo dorado, sus normas, sus preguntas y vuelve a su pantalla', async ({ page }) => {
  await page.goto('/funciones/haber-inicial/')
  await expect(page.getByRole('heading', { level: 1, name: 'Haber inicial' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Miga de pan' }).getByRole('link', { name: 'Funciones' })).toHaveAttribute('href', '/funciones/')
  await expect(page.locator('#ejemplo').getByText('$ 1.253.182,22').first()).toBeVisible()
  await expect(page.locator('#normas').getByText(/^Ley 24\.241/).first()).toBeVisible()
  await expect(page.locator('#preguntas dt')).not.toHaveCount(0)
  await expect(page.locator('.sitio-llamado').getByRole('link', { name: 'Ingresar' }))
    .toHaveAttribute('href', `${APP}/ingresar?volver=%2Fhaber-inicial`)

  // Las preguntas del módulo van también en su FAQPage.
  const datos = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((json) => JSON.parse(json))
  expect(datos.map((dato) => dato['@type'])).toEqual(expect.arrayContaining(['Organization', 'BreadcrumbList', 'FAQPage']))
})

test('la trazabilidad comprueba la firma Ed25519 de la constancia de ejemplo en el navegador', async ({ page }) => {
  await page.goto('/trazabilidad/#firma')
  const comprobar = page.getByRole('button', { name: 'Comprobar la firma' })
  await expect(comprobar).toBeEnabled()
  await comprobar.click()
  await expect(page.getByRole('status')).toContainText('La firma es válida')

  await page.getByLabel('Cambiar un carácter de la huella').check()
  await expect(page.getByRole('status')).toBeEmpty()
  await page.getByRole('button', { name: 'Comprobar la firma' }).click()
  await expect(page.getByRole('status')).toContainText('La firma no corresponde')
})

test('en el teléfono, la navegación va en el menú, que abre sin JavaScript', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/funciones/')
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeHidden()
  await page.getByLabel('Menú del sitio').first().click()
  const menu = page.getByRole('navigation', { name: 'Menú del sitio' })
  await expect(menu.getByRole('link', { name: 'Trazabilidad' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Funciones' })).toHaveAttribute('aria-current', 'page')
  await expect(menu.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', `${APP}/ingresar`)
})

test('robots.txt deja indexar y apunta al sitemap, que lista cada página y no la 404', async ({ request, page }) => {
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Allow: /')
  expect(robots).toContain('Sitemap: http://localhost:4321/sitemap-index.xml')
  const indice = await (await request.get('/sitemap-index.xml')).text()
  const mapa = indice.match(/<loc>([^<]+)<\/loc>/)?.[1]
  expect(mapa).toBeTruthy()
  const sitemap = await (await request.get(new URL(mapa!).pathname)).text()
  for (const ruta of PAGINAS) expect(sitemap).toContain(`<loc>http://localhost:4321${ruta}</loc>`)
  expect(sitemap).not.toContain('/404')

  await page.goto('/no-existe/')
  await expect(page.getByRole('heading', { level: 1, name: 'Esta página no existe' })).toBeVisible()
})

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('la portada se lee entera: el h1, la cifra, los pasos, el QR y los billetes', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible()
    await expect(page.locator('.landing-veredicto .result-total')).toHaveText('$ 1.253.182,22')
    // Los siete pasos van plegados, en el HTML, y se abren sin JavaScript.
    await page.getByText('Ver los 7 pasos').click()
    await expect(page.getByRole('list', { name: 'Pasos del cálculo' }).getByText(/Prestación Básica Universal/)).toBeVisible()
    await expect(page.getByRole('img', { name: /Código QR para verificar la constancia/ })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: 'Entregás' })).toBeVisible()
    await expect(page.getByText('Los datos con que se calcularon los ejemplos de esta página')).toBeVisible()
    await expect(page.locator('.landing-billete')).toHaveCount(MODULOS.length)
    await expect(page.locator('.landing')).not.toHaveAttribute('data-emision', /.*/)
  })

  test('la página de un módulo y la trazabilidad se leen; la firma explica que necesita JavaScript', async ({ page }) => {
    await page.goto('/funciones/liquidacion-de-sentencias/')
    await expect(page.locator('#ejemplo .sitio-ejemplo')).not.toHaveCount(0)
    await page.goto('/trazabilidad/')
    await expect(page.getByRole('button', { name: 'Comprobar la firma' })).toBeDisabled()
    // Chromium con JavaScript apagado por Playwright no muestra <noscript>: se controla que esté en el HTML.
    expect(await page.content()).toContain('<noscript><p class="sitio-aviso">La comprobación necesita JavaScript.')
  })
})

test.describe('temas y colores forzados', () => {
  for (const esquema of ['light', 'dark'] as const) {
    test(`en ${esquema === 'light' ? 'claro' : 'oscuro'}, la portada y un módulo no desbordan a 360 px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: esquema })
      await page.setViewportSize({ width: 360, height: 800 })
      for (const ruta of ['/', '/funciones/movilidad/']) {
        await page.goto(ruta)
        expect(await desborde(page)).toBeLessThanOrEqual(0)
      }
    })
  }

  test('con colores forzados, la viñeta del módulo se oculta y nada desborda', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto('/funciones/pension-por-fallecimiento/')
    await expect(page.locator('.sitio-portada-grabado')).toBeHidden()
    expect(await desborde(page)).toBeLessThanOrEqual(0)
  })

  test('con colores forzados, el texto y el gráfico de la portada toman los colores del sistema', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' })
    await page.goto('/')
    const colores = await page.evaluate(() => {
      const de = (selector: string, propiedad: 'color' | 'fill' | 'backgroundImage') =>
        getComputedStyle(document.querySelector(selector)!)[propiedad]
      return {
        titulo: de('.landing-titulo', 'color'),
        cuerpo: de('body', 'color'),
        mes: de('.landing-grafico-mes', 'fill'),
        heroe: de('.landing-heroe', 'backgroundImage'),
      }
    })
    // El tema claro del sistema: CanvasText es negro. Las capturas de página completa no lo muestran (ver MEMORY.md).
    expect(colores.titulo).toBe(colores.cuerpo)
    expect(colores.mes).toBe(colores.cuerpo)
    expect(colores.heroe).toBe('none')
  })
})
