import { expect, test, type Page } from './fixtures'

test('carga la interfaz inicial y permite navegar a Haber inicial', async ({ page }) => {
  await page.goto('/inicio')
  await expect(page.getByRole('heading', { level: 1, name: '¿Qué caso trabajamos hoy?' })).toBeVisible()

  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Haber inicial', exact: true }).click()
  await expect(page).toHaveTitle('Haber inicial | Iusia')
  await expect(page.getByRole('link', { name: 'Ir a la carga del caso' })).toBeVisible()
})

/** Los montos publicados se consultan en Calculadoras desde el #411: la carga ya no los muestra. */
async function consultarMontos(page: Page) {
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Montos de un período' }).click()
  await page.getByLabel(/^Período/).fill('2026-11')
  await page.getByRole('button', { name: 'Consultar montos' }).click()
}

test('muestra los montos, el período y la fuente que devuelve Prism', async ({ page }) => {
  await consultarMontos(page)
  await expect(page.getByRole('heading', { name: 'Montos de 11/2026' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Haber mínimo/ })).toContainText('$ 444.158,46')
  await expect(page.getByRole('row', { name: /Movilidad del mes/ })).toContainText('1,93 %')
  await expect(page.getByRole('link', { name: /Res\. ANSES 304\/2026/ }).first()).toHaveAttribute('href', /^https:\/\//)
})

test('permite reintentar cuando los montos no están disponibles', async ({ page }) => {
  const amountsRoute = '**/v1/montos/2026-11'
  await page.route(amountsRoute, (route) => route.abort())
  await consultarMontos(page)
  await expect(page.getByRole('status').filter({ hasText: 'No pudimos consultar los montos' })).toBeVisible()

  await page.unroute(amountsRoute)
  await page.getByRole('button', { name: 'Consultar montos' }).click()
  await expect(page.getByRole('heading', { name: 'Montos de 11/2026' })).toBeVisible()
})
