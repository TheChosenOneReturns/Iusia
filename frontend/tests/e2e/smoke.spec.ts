import { expect, test } from './fixtures'

test('carga la interfaz inicial y permite navegar a Haber inicial', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByRole('heading', { level: 1, name: '¿Qué caso trabajamos hoy?' })).toBeVisible()

  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Haber inicial', exact: true }).click()
  await expect(page).toHaveTitle('Haber inicial | Iusia')
  await expect(page.getByRole('link', { name: 'Ir a la carga del caso' })).toBeVisible()
})

test('muestra los montos, el período y la fuente que devuelve Prism', async ({ page }) => {
  await page.goto('/caso')
  // v5: tres cifras a la vista; la tabla con sus normas, a un clic.
  await expect(page.getByText('Movilidad del mes')).toBeVisible()
  await page.getByText('Todos los montos, con su norma').click()
  const table = page.getByRole('table', { name: 'Período 11/2026' })
  const minimum = table.getByRole('row', { name: /Haber mínimo/ })
  await expect(minimum.getByRole('cell', { name: '$ 444.158,46' })).toBeVisible()
  await expect(table.getByRole('cell', { name: '1,93 %' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Res. ANSES 304/2026' })).toHaveAttribute(
    'href',
    'https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto',
  )
})

test('permite reintentar cuando los montos no están disponibles', async ({ page }) => {
  const amountsRoute = '**/v1/montos/2026-11'
  await page.route(amountsRoute, (route) => route.abort())
  await page.goto('/caso')
  await expect(page.getByRole('status').filter({ hasText: 'No pudimos leer' })).toContainText('No pudimos leer la respuesta de la API')

  await page.unroute(amountsRoute)
  await page.getByRole('button', { name: 'Reintentar consulta' }).click()
  await page.getByText('Todos los montos, con su norma').click()
  await expect(page.getByRole('table', { name: 'Período 11/2026' })).toBeVisible()
})
