import { expect, test } from './fixtures'
import { chooseTeaching, compareRegimes } from './encuadre'

for (const ancho of [1280, 360]) {
  test(`compara los regímenes de un caso y elige una vía, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await compareRegimes(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await chooseTeaching(page)
  })
}
