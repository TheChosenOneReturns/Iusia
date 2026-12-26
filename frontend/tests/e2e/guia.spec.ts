import { expect, test } from './fixtures'
import { esperarLuz, pantallas, queFuncionan, recorrerElPrimerCaso, recorrerLaPantalla, verFuncionando } from './guia'

// Con las fichas, como lo ve quien entra por primera vez.
test.use({ todoJunto: false })

test('la guía recorre un caso de ejemplo, de la carga a la entrega', async ({ page }) => {
  test.slow()
  await recorrerElPrimerCaso(page)
})

for (const ruta of pantallas) {
  test(`la guía de ${ruta} señala algo que existe en cada paso`, async ({ page }) => {
    await recorrerLaPantalla(page, ruta)
  })
}

for (const ruta of queFuncionan) {
  test(`${ruta} se ve funcionando con datos de ejemplo`, async ({ page }) => {
    test.slow()
    await verFuncionando(page, ruta)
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

test('la pluma escribe el caso en la pantalla real, y al seguir antes de tiempo queda entero', async ({ page }) => {
  await page.goto('/guia')
  await page.getByRole('button', { name: 'Empezar el recorrido' }).click()
  const siguiente = page.locator('.guia-tarjeta').getByRole('button', { name: 'Siguiente' })
  await expect(page.locator('.guia[data-iluminado]')).toHaveCount(1)
  await siguiente.click()
  // Los campos arrancan vacíos y se completan sin que nadie los toque.
  await expect(page.locator('#fecha_nacimiento')).toHaveValue('')
  await expect(page.locator('#periodo_alta')).toHaveValue('2026-11', { timeout: 15_000 })
  await expect(page.locator('#sexo')).toHaveValue('varon')
  await siguiente.click()
  await expect(page.getByRole('heading', { name: 'Los trabajos, con sus fechas' })).toBeFocused()
  await siguiente.click()
  await expect(page.getByRole('heading', { name: 'Los sueldos, o un promedio' })).toBeFocused()
  await siguiente.click()
  await expect(page.getByText('Revisar 2 períodos de servicios')).toBeVisible()
  await expect(page.getByText('Simulación · $ 2.000.000,00')).toBeVisible()
})

// Un doble clic en «Siguiente» no le da tiempo a la pluma: el ejemplo tiene que quedar escrito igual y calcular.
for (const [ruta, resultado] of [['/pension', '#pension-veredicto .result-primary'], ['/retiro-invalidez', '#retiro-veredicto .result-primary'], ['/liquidacion', '#liquidacion-veredicto .result-primary']] as const) {
  test(`${ruta}: avanzar muy rápido no deja el ejemplo a medias`, async ({ page }) => {
    await page.goto(ruta)
    await page.getByRole('button', { name: 'Guía', exact: true }).click()
    await page.getByRole('button', { name: /Cómo se usa esta pantalla/ }).click()
    await expect(page.locator('.guia-tarjeta h2')).toBeVisible()
    await page.evaluate(async (resultado) => {
      for (let i = 0; i < 120 && !document.querySelector(resultado); i += 1) {
        document.querySelector<HTMLButtonElement>('.guia-tarjeta .guia-pie .boton-principal:not([disabled])')?.click()
        await new Promise((sigue) => requestAnimationFrame(sigue))
      }
    }, resultado)
    await expect(page.locator(resultado)).toBeVisible({ timeout: 15_000 })
  })
}

test('«Reproducir» avanza sola, se puede pausar y también se pasa con las flechas', async ({ page }) => {
  test.slow()
  await page.goto('/calculadoras')
  await page.evaluate(() => localStorage.removeItem('iusia-guia-vistos'))
  await page.goto('/caso')
  await page.getByRole('button', { name: 'Guía', exact: true }).click()
  await page.getByRole('button', { name: /Cómo se usa esta pantalla/ }).click()
  const tarjeta = page.locator('.guia-tarjeta')
  await expect(tarjeta.getByRole('heading', { name: 'Lo más rápido' })).toBeFocused()
  await tarjeta.getByRole('button', { name: 'Reproducir' }).click()
  await expect(tarjeta.getByRole('heading', { name: 'Cuatro pasos' })).toBeFocused({ timeout: 25_000 })
  await tarjeta.getByRole('button', { name: 'Pausar' }).click()
  await expect(tarjeta.getByRole('button', { name: 'Reproducir' })).toBeVisible()

  await tarjeta.getByRole('heading').press('ArrowRight')
  await expect(tarjeta.getByRole('heading', { name: 'Lo que ya está y lo que falta' })).toBeFocused()
  await tarjeta.getByRole('heading').press('ArrowLeft')
  await expect(tarjeta.getByRole('heading', { name: 'Cuatro pasos' })).toBeFocused()
})

test.describe('con movimiento reducido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('no hay pluma ni viajes, y el ejemplo ya está escrito', async ({ page }) => {
    await page.goto('/guia')
    await page.getByRole('button', { name: 'Empezar el recorrido' }).click()
    await expect(page.locator('.guia[data-iluminado]')).toHaveCount(1)
    await expect(page.locator('.guia-mano')).toBeHidden()
    await expect(page.locator('#fecha_nacimiento')).toHaveValue('1961-05-20')
    await page.locator('.guia-tarjeta').getByRole('button', { name: 'Siguiente' }).click()
    await expect(page.locator('.guia-tarjeta')).toHaveCSS('translate', 'none')
  })
})

test.describe('en el teléfono', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  for (const ruta of ['/inicio', '/caso', '/casos', '/casos/:id', '/cuenta', '/agenda']) {
    test(`la guía de ${ruta} ilumina cada paso, también en las barras`, async ({ page }) => {
      await recorrerLaPantalla(page, ruta)
    })
  }

  test('la tarjeta y sus botones entran en la pantalla en todo el recorrido', async ({ page }) => {
    test.slow()
    await page.goto('/inicio')
    await page.getByRole('button', { name: 'Guía', exact: true }).click()
    await page.getByRole('button', { name: /Recorrer un caso completo/ }).click()
    const tarjeta = page.locator('.guia-tarjeta')
    for (let paso = 1; paso <= 12; paso += 1) {
      await expect(tarjeta).toContainText(`${paso} de 12`, { timeout: 25_000 })
      await esperarLuz(page)
      // Las barras de la página no pueden quedar encima de «Siguiente».
      const boton = tarjeta.getByRole('button', { name: /Siguiente|Calcular/ })
      await expect(boton).toBeInViewport({ ratio: 1 })
      await boton.click()
    }
    await expect(tarjeta.getByRole('button', { name: 'Empezar un caso mío' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test('la guía empieza por lo que se está mirando, y deja la pantalla como estaba', async ({ page }) => {
  await page.goto('/casos')
  const [casos, papelera] = ['Casos', 'Papelera'].map((name) => page.getByRole('tab', { name: new RegExp(`^${name}`) }))
  const guia = page.getByRole('button', { name: 'Guía', exact: true })
  const tarjeta = page.locator('.guia-tarjeta')

  // Con un atajo, la pluma abre la pestaña; al cerrar, vuelve la que estaba.
  await expect(casos).toHaveAttribute('aria-selected', 'true')
  await guia.click()
  await page.getByRole('group', { name: 'Ir directo a una parte' }).getByRole('button', { name: 'La papelera' }).click()
  await expect(tarjeta.getByRole('heading', { name: 'La papelera guarda 10 días' })).toBeFocused({ timeout: 20_000 })
  await expect(papelera).toHaveAttribute('aria-selected', 'true')
  // La escena chica muestra que un caso se puede recuperar. Los de verdad no se tocan.
  await expect(page.locator('.escenita')).toHaveAttribute('data-fase', 'vuelve', { timeout: 15_000 })
  await expect(papelera).toContainText('0')
  await page.keyboard.press('Escape')
  await expect(casos).toHaveAttribute('aria-selected', 'true')

  // Con la papelera a la vista, es lo primero que ofrece.
  await papelera.click()
  await guia.click()
  await page.getByRole('button', { name: /Cómo funciona la papelera/ }).click()
  await tarjeta.getByRole('button', { name: 'Entendido' }).click()
  await expect(papelera).toHaveAttribute('aria-selected', 'true')

  // El menú de la cuenta lleva a la suya, que lo vuelve a abrir para mostrarlo.
  await page.locator('.app-account').click()
  await page.getByRole('button', { name: 'Cómo funciona tu cuenta' }).click()
  await expect(page).toHaveURL(/\/cuenta$/)
  await expect(page.locator('.cuenta-menu')).toBeVisible({ timeout: 15_000 })
  await esperarLuz(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('.cuenta-menu')).toHaveCount(0)
})

test('la entrega de un caso guardado también tiene su guía', async ({ page }) => {
  await page.goto('/casos/caso-calculado')
  await page.getByRole('button', { name: 'Ver resultado' }).or(page.getByRole('link', { name: 'Ver resultado' })).first().click()
  await expect(page).toHaveURL(/\/haber-inicial$/)
  await page.evaluate(() => { history.pushState(null, '', '/entrega'); dispatchEvent(new PopStateEvent('popstate')) })
  await page.getByRole('button', { name: 'Guía', exact: true }).click()
  await page.getByRole('button', { name: /Cómo se usa esta pantalla/ }).click()
  const tarjeta = page.locator('.guia-tarjeta')
  await expect(tarjeta.getByRole('heading', { name: 'Para el cliente o para el expediente' })).toBeVisible({ timeout: 20_000 })
  await esperarLuz(page)
  await tarjeta.getByRole('button', { name: 'Siguiente' }).click()
  await expect(tarjeta.getByRole('heading', { name: 'Imprimir o guardar en PDF' })).toBeVisible()
  await esperarLuz(page)
})

test('la guía de herramientas filtra por lo que se tiene y muestra la pantalla elegida', async ({ page }) => {
  await page.goto('/guia')
  await page.getByRole('group', { name: '¿Qué tenés a mano?' }).getByRole('button', { name: 'Una sentencia' }).click()
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['¿Cuánto tendría que cobrar hoy?', '¿Cuánto le deben?'])
  await page.getByRole('button', { name: 'Ver cómo se usa Liquidación de sentencias' }).click()
  await expect(page).toHaveURL(/\/liquidacion$/)
  await expect(page.locator('.guia-tarjeta').getByRole('heading', { name: 'Lo que dice el fallo' })).toBeFocused()
})
