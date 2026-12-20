import profesional from '../../../contracts/ejemplos/haber-inicial-caja-profesional.solicitud.json' with { type: 'json' }
import { calculateWithFunds, funds, verdict } from './otrasCajas'
import { expect, test } from './fixtures'

for (const ancho of [1280, 360]) {
  test(`muestra la parte de ANSES con una caja profesional, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await calculateWithFunds(page, profesional.value)
    await expect(verdict(page)).toContainText('Es la parte de ANSES, el 62,50 % de su haber')
    await expect(funds(page)).toContainText('20 años de un total de 32 años')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
