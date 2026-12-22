import { calculateLiquidation } from './liquidacionJudicial'
import { expect, test } from './fixtures'
import { abrirElMesDeMayorQuita, compararConTope, liquidacionConTope, revisarQuitas } from './topesYQuitas'

// T-197 contra FastAPI: de la quita que muestra el comparativo a la fila de ese mes, con los mismos importes.
test('del comparativo al mes exacto de mayor quita con el backend real', async ({ page }) => {
  await compararConTope(page)
  await revisarQuitas(page)
  await abrirElMesDeMayorQuita(page)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()

  const mes = page.getByRole('dialog', { name: '06/2024' })
  await expect(mes).toContainText('$ 1.592.416,81')
  await expect(mes).toContainText('$ 1.392.450,38')
  await expect(mes).toContainText('$ 199.966,43')
  await expect(mes).toContainText('12,56 %')
})

test('la liquidación reproduce el ejemplo del contrato', async ({ page }) => {
  await calculateLiquidation(page, liquidacionConTope)
  const resultado = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(resultado).toContainText('Mayor quita en 03/2024: $ 240.664,03 de $ 1.145.353,57.')
  await expect(resultado).toContainText('Último mes, 07/2024: $ 290.028,17 de $ 1.740.682,98 (16,66 %).')
  await expect(resultado).toContainText('Meses con quita: 6 meses, 4 llegan al 15 %.')
})
