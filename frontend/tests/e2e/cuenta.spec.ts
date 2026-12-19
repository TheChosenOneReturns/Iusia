import { abrirEjemplo } from './abrirEjemplo'
import { expect, test, type Page } from './fixtures'

// Cuenta de prueba del repositorio en memoria (src/lib/casos/mock.ts, MOCK_CUENTA). Datos ficticios.
const cuenta = { correo: 'laura@ejemplo.test', contrasena: 'iusia-demo-2026' }

// Estas pruebas recorren el acceso: arrancan sin sesión.
test.use({ conSesion: false })

async function ingresar(page: Page) {
  await page.getByLabel('Correo').fill(cuenta.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(cuenta.contrasena)
  await page.getByRole('button', { name: 'Ingresar' }).click()
}

// DESIGN.md §16, V4.3: ingresa, crea un caso, calcula, sale, vuelve y lo retoma (sin recargar: el mock vive en memoria).
test('guarda un caso con cuenta, sale y lo retoma', async ({ page }) => {
  await page.goto('/ingresar')
  await ingresar(page)
  await expect(page.getByRole('button', { name: /Cuenta de Laura Ficticia/ })).toBeVisible()

  await abrirEjemplo(page)
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
  // La solicitud importada crea su propio borrador. Esperar su nombre evita competir con el autoguardado.
  const borrador = page.getByRole('link', { name: /^Borrador del / })
  await expect(borrador).toBeVisible()
  const nombre = await borrador.innerText()
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText(`Caso guardado: ${nombre}`)).toBeVisible()

  // El menú de la cuenta (v5.5) tiene «Salir».
  await page.getByRole('button', { name: /Cuenta de Laura Ficticia/ }).click()
  await page.getByRole('dialog', { name: 'Tu cuenta' }).getByRole('button', { name: 'Salir' }).click()
  // Salir lleva al acceso limpio: la plataforma no se ve sin cuenta.
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible()
  await expect(page).toHaveURL(/\/ingresar$/)

  await ingresar(page)
  await page.getByRole('link', { name: /Casos guardados/ }).first().click()
  const table = page.getByRole('table', { name: 'Casos del estudio' })
  await table.getByRole('button', { name: `Abrir ${nombre}` }).click()
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
  await expect(page.getByRole('link', { name: nombre })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('modo simulación')
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => !key.startsWith('iusia-')))).toEqual([])
})

// DESIGN.md §3.7: sin cuenta no se entra a ninguna pantalla; al ingresar se vuelve a la que se pidió.
test('sin cuenta lleva al acceso y vuelve a la pantalla pedida', async ({ page }) => {
  await page.goto('/movilidad')
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fmovilidad$/)
  await expect(page.getByRole('link', { name: 'Seguir sin cuenta' })).toHaveCount(0)
  await ingresar(page)
  await expect(page.getByRole('heading', { name: 'Simulador de movilidad previsional' })).toBeVisible()
  await expect(page).toHaveURL(/\/movilidad$/)

  // La sesión se recuerda en la pestaña: una recarga no pide ingresar de nuevo.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Simulador de movilidad previsional' })).toBeVisible()
})
