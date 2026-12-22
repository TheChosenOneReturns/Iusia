import { expect, test } from './fixtures'
import { abrirElResumen, hojasDelPdf, revisarLosDos } from './informe'
import { compararConTope } from './topesYQuitas'

// E3-07 contra Prism: una hoja para el cliente y el expediente técnico, desde el mismo cálculo.
test('del comparativo sale una hoja para el cliente y su expediente, con la misma versión', async ({ page }) => {
  await compararConTope(page)
  await abrirElResumen(page)
  await expect(page.locator('.hoja-resumen')).toContainText('Demostración: los importes son de un ejemplo')
  await revisarLosDos(page)
})

test('«Los dos» imprime primero la hoja del cliente y después el expediente', async ({ page }) => {
  await compararConTope(page)
  await abrirElResumen(page)
  await page.getByRole('button', { name: 'Expediente técnico' }).click()
  await page.locator('.entrega-portada').waitFor()
  const solo = await hojasDelPdf(page)
  await page.getByRole('button', { name: 'Los dos' }).click()
  await page.locator('.hoja-resumen').waitFor()
  expect(await hojasDelPdf(page)).toBe(solo + 1)
})

test('en 360 px la hoja se lee sin desplazar la página', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await compararConTope(page)
  await abrirElResumen(page)
  await expect(page.locator('.hoja-resumen')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
