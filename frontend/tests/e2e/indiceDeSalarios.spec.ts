import { expect, test } from './fixtures'
import { actualizarConSalarios } from './indiceDeSalarios'

test('actualiza importes con el índice de salarios del INDEC', async ({ page }) => {
  await actualizarConSalarios(page)
})

test('Índices dice dónde se corta la serie de salarios', async ({ page }) => {
  await page.goto('/indices')
  await page.getByRole('button', { name: 'Salarios 2001-2015', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Índice de salarios, nivel general, serie anterior' })).toBeVisible()
  await expect(page.getByText(/no publicó un empalme entre las dos/)).toBeVisible()
  await expect(page.getByRole('table', { name: 'Mes por mes' }).getByRole('row').nth(1)).toContainText('188,32')
})
