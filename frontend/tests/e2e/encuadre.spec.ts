import { expect, test } from './fixtures'
import { chooseTeaching, compareRegimes, compareTwoRegimes } from './encuadre'

for (const ancho of [1280, 360]) {
  test(`compara los regímenes de un caso y elige una vía, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await compareRegimes(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await chooseTeaching(page)
  })
}

test('con dos regímenes especiales a la vez informa el reclamo aparte de las vías (T-189)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await compareTwoRegimes(page)
  expect(response.request().headers().prefer).toBe('example=investigador_y_universitario')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
