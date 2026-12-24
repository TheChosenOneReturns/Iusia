import type { Locator } from '@playwright/test'
import { abrirEjemplo } from './abrirEjemplo'
import { expect, test } from './fixtures'

/** Los desplegables que salen de un botón se corren para entrar, esté donde esté el botón según el ancho. */
const entra = async (caja: Locator, ancho: number) => {
  await expect(caja).toBeVisible()
  await expect.poll(async () => {
    const { x, width } = (await caja.boundingBox())!
    return x >= 0 && x + width <= ancho
  }).toBe(true)
}

for (const [ancho, alto] of [[360, 780], [768, 1024], [1280, 800]] as const) {
  test(`a ${ancho} px, las etapas del caso y «Entregar» se abren enteros`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto('/inicio')
    await abrirEjemplo(page)
    const visible = await page.evaluate(() => document.documentElement.clientWidth)

    await page.getByRole('button', { name: /^Etapa/ }).click()
    await entra(page.locator('.case-thread-list'), visible)
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Entregar', exact: true }).click()
    await entra(page.getByRole('group', { name: 'Exportar informe' }), visible)
  })
}

for (const [ancho, minimo] of [[360, 300], [390, 330], [820, 330]] as const) {
  // El vidrio de la barra los encerraba: en el teléfono salían de menos de 180 px.
  test(`a ${ancho} px, «Guía» y el menú de la cuenta tienen lugar para leerse`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 844 })
    await page.goto('/cuenta')
    const visible = await page.evaluate(() => document.documentElement.clientWidth)
    for (const [boton, menu] of [[page.getByRole('button', { name: 'Guía', exact: true }), '.ayuda-menu'], [page.locator('.app-account'), '.cuenta-menu']] as const) {
      await boton.click()
      await entra(page.locator(menu), visible)
      expect((await page.locator(menu).boundingBox())!.width).toBeGreaterThanOrEqual(minimo)
      await page.keyboard.press('Escape')
      await expect(page.locator(menu)).toHaveCount(0)
    }
  })
}
