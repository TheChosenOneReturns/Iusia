import { compararConBono, revisarElBono } from './bonoComparado'
import { expect, test } from './fixtures'

// T-223 contra Prism, con el ejemplo `con_bono` del contrato T-221.
test('el comparativo muestra el bono con lo cobrado y con cada escenario', async ({ page }) => {
  await compararConBono(page)
  await revisarElBono(page)
})

test('en el teléfono, el bono va en fichas sin desplazar la página', async ({ page }) => {
  await compararConBono(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await revisarElBono(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
