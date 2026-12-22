import { expect, test, type Page } from './fixtures'
import { hojasDelPdf } from './informe'

// E4-03 contra Prism, con el caso de demostración: lo entregado se abre desde la portada, se lee en el teléfono y se imprime.
const ENTREGA = '/casos/caso-desactualizado/entregas/entrega-01'

const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('de la portada a lo entregado, con su enlace para pasar', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/casos/caso-desactualizado')
  const entregas = page.getByRole('region', { name: 'Entregas' })
  await entregas.getByRole('button', { name: /^Copiar el enlace a Resumen/ }).click()
  const enlace = await page.evaluate(() => navigator.clipboard.readText())
  expect(new URL(enlace).pathname).toBe(ENTREGA)
  await entregas.getByRole('link', { name: /^Abrir Resumen/ }).click()
  await page.waitForURL(`**${ENTREGA}`)
  await expect(page.getByRole('heading', { level: 1, name: /^Lo entregado el / })).toBeFocused()
  await expect(page).toHaveTitle(/Lo entregado/)
  await expect(page.locator('.hoja-resumen')).toContainText('Rodríguez Ficticio, Marta')

  // El mismo enlace, abierto de cero.
  await page.goto(enlace)
  await expect(page.locator('.hoja-resumen')).toContainText('Rodríguez Ficticio, Marta')
})

test('en papel sale solo la hoja, que dice de qué día es la copia', async ({ page }) => {
  await page.goto(ENTREGA)
  await page.locator('.hoja-resumen').waitFor()
  expect(await hojasDelPdf(page)).toBe(1)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('heading', { level: 1, name: /^Lo entregado el / })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Volver a imprimir' })).toBeHidden()
  const margenes = await page.evaluate(() => [...document.styleSheets].flatMap((hoja) => [...hoja.cssRules])
    .filter((regla): regla is CSSMediaRule => regla instanceof CSSMediaRule && regla.conditionText === 'print')
    .flatMap((regla) => [...regla.cssRules]).map((regla) => regla.cssText).filter((texto) => texto.includes('copia de lo entregado')))
  expect(margenes.join('\n')).toContain('Resumen para el cliente · copia de lo entregado el ')
})

for (const ancho of [360, 768]) {
  test(`en ${ancho} px se lee sin desplazar la página`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await page.goto(ENTREGA)
    await page.locator('.hoja-resumen').waitFor()
    expect(await desborde(page)).toBeLessThanOrEqual(0)
    await page.goto('/casos/caso-desactualizado')
    await page.getByRole('region', { name: 'Entregas' }).getByRole('link', { name: /^Abrir / }).waitFor()
    expect(await desborde(page)).toBeLessThanOrEqual(0)
  })
}
