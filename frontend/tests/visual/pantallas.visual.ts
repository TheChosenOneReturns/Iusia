import { abrirGuia, esperarLuz, queFuncionan } from '../e2e/guia'
import { expect, test, type Page } from '../e2e/fixtures'

const fijas = ['/dev/piezas', '/inicio', '/agenda', '/clientes', '/casos', '/casos/caso-calculado', '/caso', '/indices', '/cuenta', '/guia']

/** Con datos de ejemplo y hasta el último paso: la guía los carga y calcula. */
async function hastaElResultado(page: Page) {
  await abrirGuia(page, /Cómo se usa esta pantalla/)
  const tarjeta = page.locator('.guia-tarjeta')
  const titulo = tarjeta.getByRole('heading')
  for (;;) {
    await expect(titulo).toBeVisible({ timeout: 20_000 })
    const actual = await titulo.innerText()
    if (actual === 'Así funciona') return
    await esperarLuz(page)
    await tarjeta.locator('.guia-pie .boton-principal').click()
    await expect(titulo).not.toHaveText(actual)
  }
}

test.use({ todoJunto: false, viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } })

async function capturar(page: Page, nombre: string) {
  // Lo que flota queda pegado en cualquier lado de una captura larga, y las marcas de la guía no son de la pantalla.
  await page.addStyleTag({ content: '.guia, .guia *, .app-topbar, .case-bar, .toaster { visibility: hidden !important }' })
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot(`${nombre}.png`, { fullPage: true, timeout: 20_000 })
}

const nombreDe = (ruta: string) => ruta.slice(1).replaceAll('/', '-')

for (const ruta of [...fijas, ...queFuncionan]) {
  test(`${ruta} se ve igual`, async ({ page }) => {
    // Las fechas de «hoy» no cambian la captura.
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00-03:00'))
    await page.goto(ruta)
    await page.locator('main h1').first().waitFor()
    if (queFuncionan.includes(ruta)) await hastaElResultado(page)
    await capturar(page, nombreDe(ruta))
  })
}

test('las piezas se ven igual en oscuro y en el teléfono', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/dev/piezas')
  await page.locator('main h1').first().waitFor()
  await capturar(page, 'piezas-oscuro')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 390, height: 844 })
  await capturar(page, 'piezas-telefono')
})
