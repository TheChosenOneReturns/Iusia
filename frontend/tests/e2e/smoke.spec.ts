import { expect, test } from '@playwright/test'

test('carga la interfaz inicial y permite navegar a Haber inicial', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { level: 1, name: /carga del caso e historia laboral/i }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Haber inicial' }).click()
  await expect(page).toHaveTitle('Haber inicial | Iusia')
  await expect(page.getByText('$ 1.253.182,22')).toBeVisible()
})
