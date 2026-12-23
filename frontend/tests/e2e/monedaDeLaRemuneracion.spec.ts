import { expect, test } from './fixtures'
import { cargarLosSueldosDeSuEpoca } from './monedaDeLaRemuneracion'

test('con sueldos en su moneda, la demostración muestra el ejemplo de T-237', async ({ page }) => {
  await cargarLosSueldosDeSuEpoca(page)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  await expect(page).toHaveURL('/haber-inicial')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 671.049,86')
  await page.getByRole('button', { name: /Trazabilidad del cálculo/ }).click()
  const pasos = page.getByRole('region', { name: 'Trazabilidad del cálculo' })
  await pasos.getByRole('button', { name: 'Expandir fórmulas' }).click()
  await expect(pasos.getByText(/las de 6 meses se pasaron de pesos ley, pesos argentinos y australes a pesos, sin redondear/)).toBeVisible()
})
