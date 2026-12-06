import { expect, test } from './fixtures'

// Pública: quien recibe el expediente no tiene cuenta (T-58). Prism devuelve el ejemplo del contrato, firmado con
// su clave de ejemplo, así que la firma también se comprueba en el navegador.
test.use({ conSesion: false })

test('comprueba una constancia sin cuenta y sin datos de la persona', async ({ page }) => {
  await page.goto('/verificacion')
  await expect(page).toHaveTitle('Verificar una constancia | Iusia')

  await page.getByRole('textbox', { name: 'Código de verificación' }).fill('k3v9 q2m8 zt4a p8zb s996')
  await page.getByRole('button', { name: 'Verificar' }).click()

  await expect(page).toHaveURL('/verificacion/K3V9Q2M8ZT4A-P8ZBS996')
  await expect(page.getByRole('heading', { name: 'La constancia es auténtica' })).toBeVisible()
  await expect(page.getByText('Comprobada por el servidor y también en este navegador, con la clave pública.')).toBeVisible()
  await expect(page.getByText('Haber inicial')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('1253182')

  await page.getByText('Detalles técnicos').click()
  await expect(page.getByText('Huella del registro')).toBeVisible()
})
