import { expect, test } from './fixtures'
import { pantallas, recorrerElPrimerCaso, recorrerLaPantalla } from './guia'

test('la guía recorre un caso de ejemplo, de la carga a la entrega', async ({ page }) => {
  test.slow()
  await recorrerElPrimerCaso(page)
})

for (const ruta of pantallas) {
  test(`la guía de ${ruta} señala algo que existe en cada paso`, async ({ page }) => {
    await recorrerLaPantalla(page, ruta)
  })
}

test('si la persona se va, el recorrido queda en pausa y se puede retomar', async ({ page }) => {
  await page.goto('/inicio')
  await page.getByRole('button', { name: 'Guía', exact: true }).click()
  await page.getByRole('button', { name: /Recorrer un caso completo/ }).click()
  const titulo = page.locator('.guia-tarjeta').getByRole('heading', { name: 'Se empieza por la Historia Laboral' })
  // El título ya tiene el foco mientras la pantalla cambia: hay que esperar a que la guía llegue.
  await expect(page).toHaveURL(/\/caso$/)
  await expect(page.locator('.guia[data-iluminado]')).toHaveCount(1)
  await expect(titulo).toBeFocused()

  // La guía no bloquea la aplicación: el menú sigue andando.
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Calculadoras' }).click()
  await expect(page).toHaveURL(/\/calculadoras$/)
  const pausa = page.getByRole('group', { name: 'Recorrido en pausa' })
  await pausa.getByRole('button', { name: 'Volver al recorrido' }).click()
  await expect(titulo).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(page.locator('.guia')).toHaveCount(0)
})

test.describe('en el teléfono', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('la tarjeta y sus botones entran en la pantalla en todo el recorrido', async ({ page }) => {
    test.slow()
    await page.goto('/inicio')
    await page.getByRole('button', { name: 'Guía', exact: true }).click()
    await page.getByRole('button', { name: /Recorrer un caso completo/ }).click()
    const tarjeta = page.locator('.guia-tarjeta')
    for (let paso = 1; paso <= 11; paso += 1) {
      await expect(tarjeta).toContainText(`${paso} de 11`, { timeout: 25_000 })
      await expect(page.locator('.guia[data-iluminado]')).toHaveCount(1, { timeout: 25_000 })
      // Las barras de la página no pueden quedar encima de «Siguiente».
      const boton = tarjeta.getByRole('button', { name: /Siguiente|Calcular/ })
      await expect(boton).toBeInViewport({ ratio: 1 })
      await boton.click()
    }
    await expect(tarjeta.getByRole('button', { name: 'Empezar un caso mío' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test('la guía de herramientas filtra por lo que se tiene y muestra la pantalla elegida', async ({ page }) => {
  await page.goto('/guia')
  await page.getByRole('group', { name: '¿Qué tenés a mano?' }).getByRole('button', { name: 'Una sentencia' }).click()
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['¿Cuánto tendría que cobrar hoy?', '¿Cuánto le deben?'])
  await page.getByRole('button', { name: 'Ver cómo se usa Liquidación de sentencias' }).click()
  await expect(page).toHaveURL(/\/liquidacion$/)
  await expect(page.locator('.guia-tarjeta').getByRole('heading', { name: 'Sentencia, cobros y ajustes' })).toBeFocused()
})
