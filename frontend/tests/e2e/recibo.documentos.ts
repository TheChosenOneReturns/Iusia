import { expect, test, type Page, type Request } from '@playwright/test'
import metodos from '../../../contracts/ejemplos/metodos-ingreso.json' with { type: 'json' }
import montos from '../../../contracts/ejemplos/montos-2026-11.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/recibo.resultado.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/recibo.solicitud.json' with { type: 'json' }
import salud from '../../../contracts/ejemplos/salud.json' with { type: 'json' }
import sesion from '../../../contracts/ejemplos/sesion.json' with { type: 'json' }
import { generarRecibo } from './reciboGenerado'

/**
 * E2-02 con el lector de verdad. La API se responde con los ejemplos del contrato, así que se ve exactamente qué sale
 * del navegador: un pedido inesperado hace fallar la prueba.
 */
const lecturas: Record<string, unknown> = {
  '/v1/sesion': sesion.value, '/v1/cuentas/metodos': metodos.value, '/v1/salud': salud.value, '/v1/montos/2026-11': montos.value,
  '/v1/casos': { casos: [], siguiente: null },
}
let archivos: Awaited<ReturnType<typeof generarRecibo>>
test.beforeAll(async ({ browser }) => { archivos = await generarRecibo(browser) })

let recibos: Request[] = []
let inesperados: string[] = []
test.beforeEach(async ({ page, context, baseURL }) => {
  recibos = []
  inesperados = []
  await context.route('**/*', async (route) => {
    const pedido = route.request()
    const url = new URL(pedido.url())
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
    if (url.origin === baseURL && pedido.method() === 'GET') {
      if (!url.pathname.startsWith('/v1/')) return route.continue()
      if (url.pathname in lecturas) return route.fulfill({ json: lecturas[url.pathname] })
    }
    if (url.origin === baseURL && pedido.method() === 'POST' && url.pathname === '/v1/recibo') {
      recibos.push(pedido)
      return route.fulfill({ json: resultado.value })
    }
    inesperados.push(`${pedido.method()} ${url.pathname}`)
    await route.abort()
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/inicio')
  await page.getByRole('link', { name: /Tengo un recibo/ }).click()
})

const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Revisar el recibo' })

for (const [nombre, clave] of [['un PDF', 'pdf'], ['una foto acostada', 'foto']] as const) {
  test(`${nombre} da los conceptos del recibo, y solo ellos viajan`, async ({ page }) => {
    await expect(page.getByLabel('Elegir el recibo')).toBeFocused()
    await page.getByLabel('Elegir el recibo').setInputFiles(archivos[clave])
    await expect(dialogo(page)).toBeVisible({ timeout: 100_000 })
    // Leer no manda nada.
    expect(recibos).toHaveLength(0)
    await expect(dialogo(page).getByRole('img', { name: /^Página 1 del documento/ })).toBeVisible()
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/recibo-${clave}.png` })

    await dialogo(page).getByRole('button', { name: 'Clasificar los conceptos' }).click()
    await expect(dialogo(page).locator('strong', { hasText: '$ 608.182,22' })).toBeVisible()
    expect(recibos).toHaveLength(1)
    expect(recibos[0].postDataJSON()).toEqual(solicitud.value)
    expect(recibos[0].postData()).not.toMatch(/PERSONA|27-00000000|persona-ficticia|%PDF/i)

    await dialogo(page).getByLabel('Importe 4').focus()
    const marca = dialogo(page).locator('.visor-marca')
    await expect(marca).toHaveCount(1)
    await expect(dialogo(page).locator('.visor-renglon')).toContainText('OBRA SOCIAL')
    await expect(dialogo(page).getByLabel('Importe 4')).toBeFocused()
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/recibo-${clave}-clasificado.png` })

    await dialogo(page).getByRole('button', { name: 'Sumar a los haberes percibidos' }).click()
    await expect(page.getByText('Se sumó 11/2026: $ 608.182,22.')).toBeVisible()
    expect(inesperados.filter((pedido) => !pedido.startsWith('POST /v1/casos'))).toEqual([])
  })
}

test('en el teléfono se revisa sin desborde, con el original a un toque', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByLabel('Elegir el recibo').setInputFiles(archivos.pdf)
  await expect(dialogo(page)).toBeVisible({ timeout: 20_000 })
  await expect(dialogo(page).getByRole('textbox', { name: 'Concepto 1' })).toBeVisible()
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/recibo-360.png` })
  await dialogo(page).getByRole('button', { name: 'Clasificar los conceptos' }).click()
  await expect(dialogo(page).locator('strong', { hasText: '$ 608.182,22' })).toBeVisible()
  expect((await dialogo(page).locator('.historia-dialog-body').boundingBox())!.height).toBeGreaterThan(240)
  expect(await dialogo(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  await expect(dialogo(page).getByRole('button', { name: 'Sumar a los haberes percibidos' })).toBeInViewport({ ratio: 1 })
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/recibo-360-clasificado.png` })
  const ver = dialogo(page).getByRole('button', { name: /^Ver en el original: OBRA SOCIAL/ })
  await ver.click()
  await expect(dialogo(page).locator('.visor-marca')).toHaveCount(1)
  await dialogo(page).getByRole('button', { name: 'Volver a los datos' }).click()
  await expect(ver).toBeFocused()
})
