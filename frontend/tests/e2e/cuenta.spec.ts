import { expect, test, type Page } from '@playwright/test'

// Cuenta de prueba del repositorio en memoria (src/lib/casos/mock.ts, MOCK_CUENTA). Datos ficticios.
const cuenta = { correo: 'laura@ejemplo.test', contrasena: 'iusia-demo-2026' }

async function ingresar(page: Page) {
  await page.getByLabel('Correo').fill(cuenta.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(cuenta.contrasena)
  await page.getByRole('button', { name: 'Ingresar' }).click()
}

// DESIGN.md §16, V4.3: ingresa, crea un caso, calcula, sale, vuelve y lo retoma (sin recargar: el mock vive en memoria).
test('guarda un caso con cuenta, sale y lo retoma', async ({ page }) => {
  await page.goto('/ingresar')
  await ingresar(page)
  await expect(page.getByRole('link', { name: /Cuenta de Laura Ficticia/ })).toBeVisible()

  await page.getByRole('button', { name: 'Probar con un caso de ejemplo' }).click()
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar caso' }).click()
  const dialog = page.getByRole('dialog', { name: 'Guardar el caso' })
  await dialog.getByLabel('Nombre del caso').fill('Caso e2e ficticio')
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Caso guardado: Caso e2e ficticio')).toBeVisible()

  await page.getByRole('link', { name: /Cuenta de Laura Ficticia/ }).click()
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('link', { name: 'Ingresar', exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Ingresar', exact: true }).click()
  await ingresar(page)
  await page.getByRole('link', { name: /Casos guardados/ }).first().click()
  const table = page.getByRole('table', { name: 'Casos del estudio' })
  await table.getByRole('button', { name: 'Abrir Caso e2e ficticio' }).click()
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Caso e2e ficticio' })).toBeVisible()
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => !key.startsWith('iusia-')))).toEqual([])
})
