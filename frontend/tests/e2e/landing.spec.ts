import { expect, test } from './fixtures'

const TITULO = 'Cálculo previsional que se defiende número por número'
// La landing va en su propio chunk: con Vite recién levantado, la primera visita lo compila y puede pasar de 5 s.
const PRIMERA_CARGA = { timeout: 20_000 }

test.describe('sin sesión', () => {
  test.use({ conSesion: false })

  test('la raíz es la landing: el h1, el recorrido, la cifra, el comparador y la constancia', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle('Iusia · Cálculo previsional argentino con trazabilidad')
    await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible(PRIMERA_CARGA)
    const encabezado = page.getByRole('banner')
    await expect(encabezado.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/crear-cuenta')
    await expect(encabezado.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/ingresar')

    // «Ver cómo funciona» baja al recorrido en cuatro pasos.
    await page.getByRole('link', { name: 'Ver cómo funciona' }).click()
    await expect(page).toHaveURL(/#como-funciona$/)
    await expect(page.getByRole('heading', { level: 3, name: 'Cargás el caso' })).toBeVisible()

    // «Trazabilidad» lleva a la cifra, que el mazo dicta al entrar en vista.
    await encabezado.getByRole('link', { name: 'Trazabilidad' }).click()
    await expect(page).toHaveURL(/#trazabilidad$/)
    await expect(page.locator('.landing-veredicto .result-total')).toHaveText('$ 1.253.182,22')
    await expect(page.locator('.landing-veredicto .verdict-amount')).not.toHaveAttribute('data-espera', /.*/)

    // Elegir PBU en la ecuación muestra su fórmula y su norma; el pliego abre los siete pasos.
    await page.getByRole('button', { name: /Prestación Básica Universal \(PBU\): \$ 203\.182,22/ }).click()
    await expect(page.locator('.s-ecuacion-detalle')).toContainText('Prestación Básica Universal (PBU)')
    await page.getByText('Ver los 7 pasos').click()
    await page.getByRole('list', { name: 'Pasos del cálculo' }).getByRole('button').first().click()
    await expect(page.locator('.landing-folio-nombre')).toHaveText(/./)

    // El gráfico Badaro permite recorrer meses con teclado y expandir la tabla con tfoot.
    const grafico = page.getByRole('group', { name: /Evolución mensual/ })
    await grafico.scrollIntoViewIfNeeded()
    await grafico.focus()
    await page.keyboard.press('Home')
    await expect(page.locator('.landing-grafico-lectura-mes')).toHaveText('01/2006')
    await page.getByText('Ver los 15 meses').click()
    await expect(page.locator('.landing-meses tfoot td')).toHaveText('$ 5.932,32')

    // Cambiar a la pestaña «Comparar 4 escenarios» y verificar montos reales, cambio de escenario + no aplicables.
    await page.getByRole('tab', { name: 'Comparar 4 escenarios' }).click()
    await expect(page.locator('.landing-comparativo')).toContainText('$ 4.713.524,48')
    await page.getByRole('button', { name: /ISBIC hasta 02\/2009/ }).click()
    await expect(page.locator('.landing-escenario-desc')).toContainText('febrero 2009 actualizadas con el ISBIC')
    await expect(page.locator('.landing-comparativo')).toContainText('Badaro')

    // Copiar el código y comprobar la firma Ed25519 del ejemplo, de verdad, con WebCrypto.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Copiar código' }).click()
    await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()

    await page.getByRole('button', { name: 'Comprobar la firma de este ejemplo' }).click()
    await expect(page.locator('.landing-verificacion-resultado')).toContainText('La firma Ed25519 es válida')
    await expect(page.locator('.landing-constancia-hoja')).toHaveAttribute('data-comprobacion', 'valida')

    // Los datos de /v1/salud que devuelve Prism.
    await expect(page.getByText('Lo que informa el servidor ahora')).toBeVisible()

    // Sin desborde horizontal en escritorio y en móvil (390 px).
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde).toBeLessThanOrEqual(0)

    await page.setViewportSize({ width: 390, height: 844 })
    const desbordeMovil = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desbordeMovil).toBeLessThanOrEqual(0)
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
