import solicitud from '../../../contracts/ejemplos/haber-inicial-detalle.solicitud.json' with { type: 'json' }
import { expect, test, type Page } from './fixtures'

// E1-08 contra Prism: lo impreso se lee sin la pantalla y ninguna acción queda tapada en el teléfono ni con zoom.
async function abrirResultado(page: Page) {
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-ficticio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(solicitud.value)),
  })
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()
}

test('en papel, el importe va en negro sobre blanco, el desglose abierto y sin controles', async ({ page }) => {
  await abrirResultado(page)
  await page.emulateMedia({ media: 'print' })
  const veredicto = page.locator('.result-primary')
  await expect(veredicto).toHaveCSS('background-image', 'none')
  await expect(veredicto).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(veredicto.locator('.result-total')).toHaveCSS('color', 'rgb(0, 0, 0)')
  // También los datos de abajo: eran blancos, y sin los fondos desaparecían.
  for (const dato of await veredicto.locator('dd').all()) await expect(dato).toHaveCSS('color', 'rgb(0, 0, 0)')

  await expect(page.getByRole('row', { name: /Prestación Adicional por Permanencia/ })).toBeVisible()
  await expect(page.getByText('Advertencias del cálculo')).toBeVisible()
  for (const control of ['Ver fundamento de Haber inicial', 'Entregar', 'Comparar fechas de cese']) {
    await expect(page.getByRole('button', { name: control })).toBeHidden()
  }
  // La dirección de la fuente va escrita: en papel un enlace no se puede tocar.
  const fuente = page.locator('.norma-insignia a[href^="https://"]').first()
  expect(await fuente.evaluate((enlace) => getComputedStyle(enlace, '::after').content)).toContain(await fuente.getAttribute('href'))
})

test('cada hoja dice de qué caso es y cuándo se emitió, aunque el nombre lleve comillas', async ({ page }) => {
  await abrirResultado(page)
  await page.getByRole('button', { name: 'Guardar caso' }).click()
  await page.getByLabel('Nombre del caso').fill('Expediente "ficticio" 12')
  await page.getByRole('dialog', { name: 'Guardar el caso' }).getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('link', { name: 'Expediente "ficticio" 12' }).first()).toBeVisible()
  const margenes = await page.evaluate(() => [...document.styleSheets].flatMap((hoja) => [...hoja.cssRules])
    .filter((regla): regla is CSSMediaRule => regla instanceof CSSMediaRule && regla.conditionText === 'print')
    .flatMap((regla) => [...regla.cssRules]).map((regla) => regla.cssText).filter((texto) => texto.includes('@top-left')).join('\n'))
  expect(margenes).toContain('Iusia · Expediente \\"ficticio\\" 12')
  expect(margenes).toContain('Haber inicial · emitido el')
})

test('en papel, los intereses se distinguen del capital sin color', async ({ page }) => {
  // La trama de la pantalla es un degradado y el PDF lo pierde: en papel el tramo va hueco, con borde.
  await page.goto('/indices') // Los gráficos traen su hoja de estilos con la pantalla que los usa.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.setContent(`<style>${await page.evaluate(() => [...document.styleSheets].flatMap((h) => [...h.cssRules]).map((r) => r.cssText).join('\n'))}</style>
    <span class="iusia-stack-segment" data-tono="official" style="background-color: rgb(12, 122, 94)"></span>
    <span class="iusia-stack-segment" data-tono="judicial" style="background-color: rgb(47, 91, 211)"></span>`)
  await page.emulateMedia({ media: 'print' })
  const tramo = (tono: string) => page.locator(`.iusia-stack-segment[data-tono="${tono}"]`)
  await expect(tramo('official')).toHaveCSS('background-color', 'rgb(12, 122, 94)')
  await expect(tramo('judicial')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(tramo('judicial')).toHaveCSS('background-image', 'none')
  await expect(tramo('judicial')).toHaveCSS('border-top-style', 'solid')
})

test('en 360 px, «Calcular haber inicial» queda a la vista y no detrás del pie del caso', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/caso')
  await page.getByRole('button', { name: 'Continuar' }).scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Continuar' }).focus()
  const alcanza = () => page.evaluate(() => {
    const caja = document.activeElement!.getBoundingClientRect()
    return Boolean(document.elementFromPoint(caja.left + caja.width / 2, caja.top + caja.height / 2)?.closest('button') === document.activeElement)
  })
  await expect.poll(alcanza).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('con zoom al 200 %, el título de la carga entra en un renglón', async ({ page }) => {
  // 1280 px con zoom al 200 % son 640 px de ancho.
  await page.setViewportSize({ width: 640, height: 450 })
  await page.goto('/caso')
  const titulo = page.getByRole('heading', { level: 1, name: 'Carga del caso' })
  await expect(titulo).toBeVisible()
  const renglones = await titulo.evaluate((h1) => Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight)))
  expect(renglones).toBe(1)
})
