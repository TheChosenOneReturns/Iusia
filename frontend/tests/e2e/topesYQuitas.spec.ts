import { calculateLiquidation } from './liquidacionJudicial'
import { expect, test } from './fixtures'
import { abrirElMesDeMayorQuita, compararConTope, liquidacionConTope, revisarQuitas } from './topesYQuitas'

// T-197 contra Prism, con los ejemplos `con_tope` del contrato T-195.
test('el comparativo muestra la quita de cada alternativa y lleva a Liquidación', async ({ page }) => {
  await compararConTope(page)
  await revisarQuitas(page)
  await abrirElMesDeMayorQuita(page)
})

test('en el teléfono, las quitas van en fichas sin desplazar la página', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await compararConTope(page)
  await revisarQuitas(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

test('la liquidación dice en qué mes se pierde más y lo abre', async ({ page }) => {
  await calculateLiquidation(page, liquidacionConTope)
  const resultado = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(resultado).toContainText('Mayor quita en 03/2024: $ 240.664,03 de $ 1.145.353,57.')
  await resultado.getByRole('button', { name: '03/2024, ver el mes' }).click()
  const mes = page.getByRole('dialog', { name: '03/2024' })
  await expect(mes).toContainText('Haber máximo del mes')
  await page.keyboard.press('Escape')
  await expect(mes).toBeHidden()
  await expect(resultado.getByRole('button', { name: '03/2024, ver el mes' })).toBeFocused()
})
