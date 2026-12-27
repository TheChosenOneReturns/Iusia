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
  // El golpe del mazo y el cruce de la puerta; con el servidor en frío, además se compila la pantalla que llega.
  await expect(page.locator('.acceso')).toHaveCount(0, { timeout: 15_000 })
}

// DESIGN.md §16, V4.3: ingresa, crea un caso, calcula, sale, vuelve y lo retoma (sin recargar: el mock vive en memoria).
test('guarda un caso con cuenta, sale y lo retoma', async ({ page }) => {
  await page.goto('/ingresar')
  await ingresar(page)
  await expect(page.getByRole('button', { name: /Cuenta de Laura Ficticia/ })).toBeVisible()

  await abrirEjemplo(page)
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()
  // La solicitud importada crea su propio borrador, sin nombre elegido: «Guardar» lo pide.
  await expect(page.getByRole('link', { name: /^Borrador del / })).toBeVisible()
  const nombre = 'Expediente ficticio 12'
  await page.getByRole('button', { name: 'Guardar caso' }).click()
  await page.getByLabel('Nombre del caso').fill(nombre)
  await page.getByRole('dialog', { name: 'Guardar el caso' }).getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText(`Caso guardado: ${nombre}`)).toBeVisible()

  // El menú de la cuenta (v5.5) tiene «Salir».
  await page.getByRole('button', { name: /Cuenta de Laura Ficticia/ }).click()
  await page.getByRole('dialog', { name: 'Tu cuenta' }).getByRole('button', { name: 'Salir' }).click()
  // Salir lleva al acceso limpio: la plataforma no se ve sin cuenta.
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible()
  await expect(page).toHaveURL(/\/ingresar$/)

  await ingresar(page)
  // Nada del caso anterior quedó en la pestaña (E1-06).
  await expect(page.getByRole('link', { name: nombre })).toHaveCount(0)
  await page.getByRole('link', { name: /Casos guardados/ }).first().click()
  const table = page.getByRole('table', { name: 'Casos del estudio' })
  await table.getByRole('button', { name: `Abrir ${nombre}` }).click()
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()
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
  await expect(page.getByRole('heading', { level: 1, name: 'Movilidad' })).toBeVisible()
  await expect(page).toHaveURL(/\/movilidad$/)

  // La sesión se recuerda en la pestaña: una recarga no pide ingresar de nuevo.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Movilidad' })).toBeVisible()
})

// DESIGN.md §21.1bv: se entra y se sale por la puerta del palacio, y ninguna de las dos deja rastros ni pantallas a medio armar.
for (const [medida, tamano] of [['computadora', { width: 1366, height: 768 }], ['teléfono', { width: 390, height: 844 }]] as const) {
  test(`entra y sale por la puerta del palacio en ${medida}`, async ({ page }) => {
    const fallas: string[] = []
    page.on('pageerror', (error) => fallas.push(error.message))
    await page.setViewportSize(tamano)
    await page.addInitScript(() => {
      localStorage.setItem('iusia-animaciones', 'completas')
      const pasos: string[] = []
      Object.assign(window, { pasos })
      new MutationObserver(() => {
        const ahora = document.documentElement.dataset.transicion ?? 'quieta'
        if (pasos.at(-1) !== ahora) pasos.push(ahora)
      }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-transicion'] })
    })
    const pasos = () => page.evaluate(() => (window as unknown as { pasos: string[] }).pasos)
    // Ni atributos ni animaciones puestas: la navegación siguiente las heredaría.
    const rastros = () => page.evaluate(() => [
      ...Object.keys(document.documentElement.dataset).filter((d) => ['transicion', 'cruce', 'navDirection'].includes(d)),
      ...document.getAnimations().map((a) => (a.effect as KeyframeEffect | null)?.pseudoElement ?? '').filter((p) => p.startsWith('::view-transition')),
    ])

    await page.goto('/ingresar')
    await ingresar(page)
    await expect(page.getByRole('button', { name: /^Cuenta/ })).toBeVisible()
    await expect.poll(pasos).toEqual(['entrar', 'quieta'])
    expect(await rastros()).toEqual([])

    await page.getByRole('button', { name: /^Cuenta/ }).click()
    await page.getByRole('dialog', { name: 'Tu cuenta' }).getByRole('button', { name: 'Salir' }).click()
    await expect.poll(pasos).toEqual(['entrar', 'quieta', 'salir', 'quieta'])
    expect(await rastros()).toEqual([])
    // La sala vuelve entera: el palacio terminado, el nombre a la vista y el formulario listo para usar.
    await expect(page.locator('.acceso[data-vuelta] .palacio-obra')).toBeVisible()
    await expect(page.locator('.acceso-identidad')).toBeInViewport()
    await expect(page.getByText('Saliste de tu cuenta.')).toBeVisible()
    await ingresar(page)
    await expect(page.getByRole('button', { name: /^Cuenta/ })).toBeVisible()
    expect(fallas).toEqual([])
  })
}
