import { expect, test } from './fixtures'
import { conTablero, recorrerElTablero, resultadoDeEjemplo } from './tablero'

test.use({ todoJunto: false, contextOptions: { reducedMotion: 'reduce' } })

for (const ruta of conTablero) {
  test(`el resultado de ${ruta} se recorre ficha por ficha`, async ({ page }) => {
    test.slow()
    await resultadoDeEjemplo(page, ruta)
    await recorrerElTablero(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await recorrerElTablero(page)
  })
}

test('se elige con el teclado, y en papel salen todos los módulos', async ({ page }) => {
  await resultadoDeEjemplo(page, '/haber-inicial')
  const fichas = page.locator('[data-ficha] > button')
  if (await page.locator('.tablero-volver').count()) await page.locator('.tablero-volver').click()
  await fichas.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(fichas.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(fichas.nth(1)).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(page.locator('.tablero').first()).toHaveAttribute('data-fase', 'fichas')

  await page.emulateMedia({ media: 'print' })
  const sinAltura = await page.locator('[data-panel]').evaluateAll((paneles) => paneles
    .filter((panel) => panel.getBoundingClientRect().height === 0).map((panel) => (panel as HTMLElement).dataset.panel))
  // Las remuneraciones se entregan en Excel: en papel serían solo sus botones.
  expect(sinAltura).toEqual(['remuneraciones-section'])
  await expect(page.locator('.tablero-barra').first()).toBeHidden()
  // Cada paso sale con su cuenta, sin tener que elegirlo.
  const hojas = await page.locator('[data-panel="trace-section"] .fichero-hoja').evaluateAll((lista) => lista.map((hoja) => hoja.getBoundingClientRect().height))
  expect(hojas.length).toBeGreaterThan(3)
  expect(hojas.every((alto) => alto > 0)).toBe(true)
})
