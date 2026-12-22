import { expect, test, type Page } from './fixtures'

/** Clientes con varios casos (T-201), sobre los datos ficticios de la demostración. */
async function abrirCliente(page: Page, nombre: string) {
  await page.getByRole('link', { name: nombre }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible()
}

test('un cliente reúne sus casos: se vinculan, se filtran y se quitan sin perder el resultado', async ({ page }) => {
  await page.goto('/clientes')
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  const alta = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await alta.getByLabel('Nombre').fill('Pérez Ficticio, Juan')
  await alta.getByLabel('CUIL (opcional)').fill('20-00000000-2')
  await alta.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(alta.getByLabel('CUIL (opcional)')).toBeFocused()
  await expect(alta).toContainText('El CUIL no es válido')
  await alta.getByLabel('CUIL (opcional)').fill('20-00000000-1')
  await alta.getByLabel('Teléfono (opcional)').fill('11 5555-0199')
  await alta.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pérez Ficticio, Juan' })).toBeVisible()
  await expect(page.getByText('20-00000000-1')).toBeVisible()

  await page.getByRole('button', { name: 'Vincular un caso' }).click()
  const vincular = page.getByRole('dialog', { name: 'Vincular casos' })
  await expect(vincular.getByRole('checkbox').first()).toHaveAccessibleName(/Pérez Ficticio, Juan/)
  await vincular.getByRole('checkbox', { name: /Pérez Ficticio, Juan/ }).check()
  await vincular.getByRole('checkbox', { name: /Gómez Ficticia, Ana/ }).check()
  await vincular.getByRole('button', { name: 'Vincular 2 casos' }).click()
  await expect(vincular).toBeHidden()
  const casos = page.getByRole('table', { name: 'Casos de Pérez Ficticio, Juan' })
  await expect(casos.getByRole('row')).toHaveCount(3)

  // El caso equivocado se quita; el otro queda.
  await casos.getByRole('button', { name: 'Más acciones de Gómez Ficticia, Ana' }).click()
  await casos.getByRole('button', { name: 'Quitar de este cliente' }).click()
  await expect(casos.getByRole('row')).toHaveCount(2)

  await page.getByRole('link', { name: 'Volver a los clientes' }).click()
  await page.getByRole('link', { name: 'Casos guardados' }).first().click()
  const lista = page.getByRole('table', { name: 'Casos del estudio' })
  await page.getByRole('combobox', { name: 'Cliente' }).selectOption({ label: 'Pérez Ficticio, Juan' })
  await expect(lista.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('combobox', { name: 'Cliente' }).selectOption({ label: 'Sin cliente' })
  await expect(lista.locator('tbody tr')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Cliente' }).selectOption({ label: 'Todos' })
  await page.getByRole('button', { name: 'Abrir Pérez Ficticio, Juan' }).click()
  await expect(page.getByText('$ 1.253.182,22').first()).toBeVisible()
})

test('un caso nuevo desde la ficha queda a nombre del cliente', async ({ page }) => {
  await page.goto('/clientes')
  await abrirCliente(page, 'López Ficticia, Carmen')
  await page.getByRole('button', { name: 'Nuevo caso' }).click()
  await expect(page).toHaveURL(/\/caso$/)
  await expect(page.getByText('López Ficticia, Carmen').first()).toBeVisible()
  await page.getByLabel('Fecha de nacimiento').fill('1960-05-10')
  // El borrador se guarda solo, y ya queda en la ficha.
  await expect(page.getByRole('link', { name: /^Borrador del/ })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('link', { name: 'Clientes' }).first().click()
  await abrirCliente(page, 'López Ficticia, Carmen')
  await expect(page.getByRole('table', { name: 'Casos de López Ficticia, Carmen' }).locator('tbody tr')).toHaveCount(1)
})

test('entra en el teléfono, sin desbordes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const sinDesborde = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.goto('/clientes')
  await expect(page.getByRole('table', { name: 'Clientes del estudio' })).toBeVisible()
  await sinDesborde()
  await abrirCliente(page, 'López Ficticia, Carmen')
  await sinDesborde()
  await page.goto('/casos')
  await expect(page.getByRole('table', { name: 'Casos del estudio' })).toBeVisible()
  await sinDesborde()
})
