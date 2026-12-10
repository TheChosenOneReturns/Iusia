import { expect, test } from './fixtures'

const TITULO = 'Cálculo previsional que se defiende número por número'
// La landing va en su propio chunk: con Vite recién levantado, la primera visita lo compila y puede pasar de 5 s.
const PRIMERA_CARGA = { timeout: 20_000 }

test.describe('sin sesión', () => {
  test.use({ conSesion: false })

  test('la raíz es la landing: el h1, los llamados y la cifra del ejemplo dorado', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle('Iusia · Cálculo previsional argentino con trazabilidad')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible(PRIMERA_CARGA)
    const encabezado = page.getByRole('banner')
    await expect(encabezado.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/crear-cuenta')
    await expect(encabezado.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/ingresar')

    // «Ver un cálculo» baja a la cifra, que el mazo dicta al entrar en vista.
    await page.getByRole('link', { name: 'Ver un cálculo' }).click()
    await expect(page).toHaveURL(/#trazabilidad$/)
    await expect(page.locator('.landing-veredicto .result-total')).toHaveText('$ 1.253.182,22')
    await expect(page.locator('.landing-veredicto .verdict-amount')).not.toHaveAttribute('data-espera', /.*/)
    await expect(page.getByRole('heading', { level: 3, name: 'Prestación Básica Universal (PBU)' })).toBeVisible()

    // Los datos de /v1/salud que devuelve Prism.
    await expect(page.getByRole('heading', { name: 'Datos oficiales al día' })).toBeVisible()

    // Sin desborde horizontal.
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde).toBeLessThanOrEqual(0)
  })

  test('«Crear cuenta» lleva al alta', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible(PRIMERA_CARGA)
    await page.getByRole('banner').getByRole('link', { name: 'Crear cuenta' }).click()
    await expect(page).toHaveURL('/crear-cuenta')
  })
})

test('con sesión, la landing ofrece «Abrir Iusia», que lleva a Inicio', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible(PRIMERA_CARGA)
  await page.getByRole('banner').getByRole('link', { name: 'Abrir Iusia' }).click()
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByRole('heading', { level: 1, name: '¿Qué caso trabajamos hoy?' })).toBeVisible()
})
