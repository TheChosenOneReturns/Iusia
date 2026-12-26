import { expect, test, type Page } from '@playwright/test'
import { TODAS } from './herramientas'

const PAGINAS = ['/', '/funciones/', ...TODAS.map((slug) => `/funciones/${slug}/`), '/estudio/', '/trazabilidad/', '/privacidad-y-seguridad/', '/preguntas-frecuentes/']

function errores(page: Page) {
  const lista: string[] = []
  page.on('pageerror', (e) => lista.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') lista.push(m.text()) })
  return lista
}
/** Cuánto se sale la página de la pantalla, a lo ancho. */
const sobra = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** Los textos que quedan cortados a la derecha. Una sección recorta lo que se le sale, así que el ancho de la página no lo dice. Lo que se pasa con el dedo (`data-de-lado`) no cuenta. */
const cortados = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main *, footer *, header *')]
  .filter((e) => !e.closest('[aria-hidden="true"], .oculto, [data-de-lado]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && e.checkVisibility({ visibilityProperty: true }))
  .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.textContent!.trim().slice(0, 40)))

for (const ruta of PAGINAS) {
  test(`${ruta} se lee en un celular chico y en una computadora`, async ({ page }) => {
    const fallas = errores(page)
    for (const [width, height] of [[360, 740], [820, 1100], [1440, 900]] as const) {
      await page.setViewportSize({ width, height })
      await page.goto(ruta)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toBeVisible()
      expect(await sobra(page), `a ${width} px`).toBeLessThanOrEqual(0)
      expect(await cortados(page), `textos cortados a ${width} px`).toEqual([])
    }
    expect(fallas).toEqual([])
  })
}

test('una dirección que no existe ofrece por dónde seguir', async ({ page }) => {
  const respuesta = await page.goto('/no-existe/')
  expect(respuesta?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página no encontrada')
  await expect(page.getByRole('main').getByRole('link', { name: 'Ver las herramientas' })).toHaveAttribute('href', '/funciones/')
})

test('el menú del celular abre, lleva a una página y se cierra con Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const menu = page.locator('[popover]')
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: /menú/i }).click()
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: /menú/i }).click()
  await menu.getByRole('link', { name: /estudio/i }).click()
  await expect(page).toHaveURL(/\/estudio\/$/)
})

for (const [width, height] of [[1366, 633], [1440, 900], [1920, 950]] as const) {
  test(`a ${width}×${height}, cada sección entra justa en la pantalla`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const altos = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.es-pantalla, .cierre')].map((e) => [e.id || e.className, Math.round(e.getBoundingClientRect().height)] as const))
    expect(altos.length).toBeGreaterThanOrEqual(11)
    for (const [cual, alto] of altos) expect(alto, cual).toBe(height)
  })
}

test('con la rueda y con el teclado se pasa de a una sección, y nunca quedan dos a medias', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.mouse.move(700, 450)
  const alto = 900
  for (let i = 1; i <= 7; i++) {
    await page.mouse.wheel(0, 100)
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(alto * i)
    await page.waitForTimeout(200)
  }
  await page.mouse.wheel(0, -100)
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(alto * 6)
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(alto * 7)
})

test('el enlace de la portada lleva justo al comienzo de las herramientas', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Ver las doce herramientas' }).click()
  await expect.poll(() => page.locator('#preguntas').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0)
})

for (const [width, height] of [[390, 844], [820, 1100], [1000, 620]] as const) {
  test(`a ${width}×${height}, al llegar a una sección la siguiente no asoma`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const bajas = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.es-pantalla, .cierre, .heroe .texto')].filter((e) => e.getBoundingClientRect().height < innerHeight - 1).map((e) => e.className))
    expect(bajas).toEqual([])
  })
}

test('el cielo del estudio cambia con las horas', async ({ page }) => {
  await page.goto('/')
  const linea = await page.locator('.estudio .cielo').evaluate((cielo) => cielo.getAnimations().map((a) => a.timeline?.constructor.name))
  expect(linea).toEqual(['ViewTimeline'])
  const reloj = page.locator('[data-reloj]')
  await expect(reloj).toContainText('8:40')
  await page.getByRole('heading', { name: 'Casos reservados' }).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(reloj).toContainText('15:00')
})

test('hay una sola pluma y su hilo une las preguntas con la firma', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-pluma]')).toHaveCount(1)
  const tramos = await page.locator('main > section > .hilo path').evaluateAll((lineas) => lineas.map((linea) => {
    const p = linea as SVGPathElement, largo = p.getTotalLength(), a = p.getPointAtLength(0), b = p.getPointAtLength(largo)
    return { entra: Math.round(a.x), sale: Math.round(b.x), baja: Math.round(b.y), alto: p.ownerSVGElement!.clientHeight }
  }))
  expect(tramos).toHaveLength(12)
  for (const [i, tramo] of tramos.slice(1).entries()) {
    expect(tramo.entra, `tramo ${i + 1}`).toBe(tramos[i]!.sale)
    expect(tramos[i]!.baja, `tramo ${i}`).toBe(tramos[i]!.alto)
  }
})

test('si alguien toca una pieza, la pluma la deja', async ({ page }) => {
  await page.goto('/')
  const familia = page.locator('[data-familia]')
  await familia.evaluate((e) => e.scrollIntoView({ behavior: 'instant' }))
  // La pluma suma a la cuarta persona; tocar a otra la corta y deja todo como estaba.
  await expect(familia).toHaveAttribute('data-forma', '1111')
  await familia.getByRole('button', { name: /^Hija/ }).click()
  await expect(familia).toHaveAttribute('data-forma', '1010')
  await page.waitForTimeout(3200)
  await expect(familia).toHaveAttribute('data-forma', '1010')
})

test.describe('la portada', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('cada pregunta muestra el resultado de su herramienta', async ({ page }) => {
    const lista = page.locator('[data-herramientas]')
    await expect(lista.locator('.lista > li')).toHaveCount(12)
    await lista.getByRole('button', { name: '¿Cuánto se adeuda?' }).click()
    await expect(lista.getByText('$ 3.550.999,47')).toBeVisible()
    await expect(lista.getByText('$ 1.387.099,73')).toBeHidden()
    await expect(lista).toHaveAttribute('data-tono', 'liquidacion')
  })

  test('la cuenta del haber se recorre con el teclado', async ({ page }) => {
    const seccion = page.locator('[data-respaldo]')
    await seccion.getByRole('tab', { name: /^PAP/ }).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(seccion.getByRole('tab', { name: /^PC/ })).toBeFocused()
    await expect(seccion.getByRole('tabpanel')).toContainText('Prestación Compensatoria')
  })

  test('mover el mes del cese cambia el resultado', async ({ page }) => {
    const control = page.getByRole('slider', { name: 'Último mes de trabajo' })
    await control.focus()
    await page.keyboard.press('Home')
    await expect(page.locator('[data-cese] [data-titulo]')).toHaveText('No reúne los requisitos')
    await expect(control).toHaveAttribute('aria-valuetext', /No reúne los requisitos/)
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
    await expect(page.locator('[data-cese] [data-titulo]')).toHaveText('+$ 103.680,74 por mes')
    await expect(page.locator('[data-cese] [data-detalle]')).toContainText('la fecha más favorable')
  })

  test('la pensión se reparte de nuevo con cada familiar', async ({ page }) => {
    const seccion = page.locator('[data-familia]')
    await expect(seccion.locator('[data-resumen]')).toContainText('$ 1.350.000,00')
    await seccion.getByRole('button', { name: /Hijo mayor/ }).click()
    await expect(seccion.locator('[data-resumen]')).toContainText('se reduce en la misma proporción')
    await expect(seccion.locator('[data-resumen]')).toContainText('$ 1.500.000,00')
    for (const nombre of [/^Cónyuge/, /^Hija/, /^Hijo 14/, /Hijo mayor/]) await seccion.getByRole('button', { name: nombre }).click()
    await expect(seccion.locator('[data-resumen]')).toHaveText('Ninguna persona incluida tiene derecho a la pensión.')
  })

  test('con los cuatro familiares, en un celular chico no se corta ningún importe', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.locator('[data-familia]').getByRole('button', { name: /Hijo mayor/ }).click()
    expect(await cortados(page)).toEqual([])
  })

  test('la guía muestra cada pantalla', async ({ page }) => {
    const guia = page.locator('[data-guia]')
    for (const [boton, titulo] of [['La papelera', 'La papelera conserva 10 días'], ['Agenda', 'Tareas y vencimientos'], ['La cuenta', 'Modo privado']] as const) {
      await guia.getByRole('tab', { name: boton }).click()
      await expect(guia.locator('.dice h3')).toHaveText(titulo)
      await expect(guia.locator('.ventana')).toHaveAttribute('data-actuo', '')
    }
  })

  test('la guía no cambia lo que se eligió antes de que entre en pantalla', async ({ page }) => {
    const guia = page.locator('[data-guia]')
    await guia.getByRole('tab', { name: 'La papelera' }).evaluate((boton: HTMLElement) => boton.click())
    await expect(guia.locator('.dice h3')).toHaveText('La papelera conserva 10 días')
    await guia.locator('.ventana').evaluate((ventana) => ventana.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.waitForTimeout(600)
    await expect(guia.locator('.dice h3')).toHaveText('La papelera conserva 10 días')
  })

  test('la firma de la constancia vale, y deja de valer si se cambia un carácter', async ({ page }) => {
    const firma = page.locator('[data-firma]')
    const estado = firma.getByRole('status')
    await firma.getByRole('button', { name: 'Comprobar la firma' }).click()
    await expect(estado).toContainText('Firma válida')
    await firma.getByRole('button', { name: /^Parte 3/ }).click()
    await expect(estado).toContainText('Firma no válida')
    await firma.getByRole('button', { name: /^Parte 3/ }).click()
    await expect(estado).toContainText('Firma válida')
  })
})

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('todo se puede leer', async ({ page }) => {
    await page.goto('/')
    for (const texto of ['Control del haber otorgado por ANSES', 'Una guía interactiva en cada pantalla', 'Una jornada en el estudio']) await expect(page.getByRole('heading', { name: texto, exact: true }).first()).toBeVisible()
    await expect(page.locator('[data-herramientas] .panel').first()).toBeVisible()
    await expect(page.locator('[data-herramientas] .panel').last()).toBeVisible()
    await expect(page.locator('[data-respaldo] [role="tabpanel"]').first()).toBeVisible()
    await page.locator('.preguntas summary').first().click()
    await expect(page.locator('.preguntas details p').first()).toBeVisible()
  })
})

test('al final, la pluma firma con el nombre entero', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-cierre]').scrollIntoViewIfNeeded()
  await expect(page.getByRole('img', { name: 'Firma de Ariel Balmaceda' })).toBeVisible()
  await page.locator('[data-firma-manuscrita]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-firma-manuscrita] mask path:not([data-escrito])')).toHaveCount(0, { timeout: 12_000 })
})

test.describe('con movimiento reducido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('nada queda esperando una animación', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).not.toHaveAttribute('data-mueve')
    await expect(page.locator('[data-firma-manuscrita] mask path').first()).toHaveCSS('stroke-dashoffset', '0px')
    await expect(page.locator('[data-anses] [data-linea]')).toHaveCSS('stroke-dashoffset', '0px')
    await expect(page.locator('.hilo path').first()).toHaveCSS('stroke-dasharray', 'none')
    await expect(page.locator('[data-pluma]')).toHaveCSS('opacity', '0')
    // Solo sigue la barra de lectura, que no se mueve sola: acompaña el desplazamiento.
    const corren = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.timeline === document.timeline).length)
    expect(corren).toBe(0)
  })
})
