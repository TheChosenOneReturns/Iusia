import { expect, test, type Page } from './fixtures'
import { calculateLiquidation, liquidationExamples } from './liquidacionJudicial'

// T-254: los datos se pliegan al calcular, cambiar uno rehace la cuenta a la vista, y el gráfico y su planilla se siguen.

async function calcular(page: Page) {
  await page.goto('/movilidad')
  await page.getByLabel(/^Haber de partida/).fill('1253182.22')
  await page.getByLabel(/^Período base/).fill('2026-11')
  await page.getByLabel(/^Período final/).fill('2027-02')
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await expect(page.getByRole('button', { name: 'Cambiar datos' })).toBeVisible()
}

test('los datos se pliegan al calcular y la cuenta se rehace al cambiar uno', async ({ page }) => {
  await calcular(page)
  const formulario = page.getByRole('form', { name: 'Haber y período de análisis' })
  await expect(formulario).toBeHidden()

  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await expect(formulario).toBeVisible()
  const pie = page.locator('.mesa-lectura')
  await expect(pie.getByRole('button', { name: 'Ver el resultado' })).toBeEnabled()

  const haber = page.getByLabel(/^Haber de partida/)
  // Dentro de la página y no de la ventana: «Cambiar datos» todavía puede estar bajando hasta el formulario.
  const altura = () => haber.evaluate((campo) => campo.getBoundingClientRect().top + window.scrollY)
  const lugar = await altura()
  const rehecha = page.waitForRequest((pedido) => pedido.url().endsWith('/v1/movilidad') && pedido.method() === 'POST')
  await haber.fill('1300000')
  await expect(pie).toHaveAttribute('data-viejo', 'true')
  await expect(page.locator('.mesa-resultado')).toHaveAttribute('inert', '')
  // Lo dice el pie: ningún aviso corre el formulario mientras se escribe.
  await expect(page.getByText(/quedó desactualizado/)).toHaveCount(0)
  expect(await altura()).toBeCloseTo(lugar, 0)
  expect((await rehecha).postDataJSON()).toMatchObject({ haber: '1300000.00' })
  await expect(pie).not.toHaveAttribute('data-viejo')
  // Quien está cargando sigue en su campo.
  await expect(haber).toBeFocused()

  await haber.fill('')
  await expect(pie).toContainText('Falta un dato para rehacerla')
  await expect(haber).not.toHaveAttribute('aria-invalid', 'true')

  await haber.fill('1300000')
  await pie.getByRole('button', { name: 'Ver el resultado' }).click()
  await expect(formulario).toBeHidden()
})

test('en el teléfono, el importe del pie queda a la vista y no tapa la barra del caso', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await calcular(page)
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  const pie = page.locator('.mesa-lectura')
  await expect(pie).toBeInViewport({ ratio: 1 })
  await expect.poll(async () => {
    const [lectura, barra] = await Promise.all([pie.boundingBox(), page.locator('.case-bar').boundingBox()])
    return Boolean(lectura && barra && lectura.y + lectura.height <= barra.y)
  }).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('el mes que se mira en la planilla se marca en el gráfico, y al revés', async ({ page }) => {
  await calcular(page)
  const grafico = page.locator('#movilidad-grafico')
  const filas = page.locator('.data-table tr[data-mes]')
  const primera = filas.first()
  await primera.scrollIntoViewIfNeeded()
  await primera.hover()
  const [anio, mes] = (await primera.getAttribute('data-mes'))!.split('-').map(Number)
  const nombre = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(new Date(anio, mes - 1, 1))
  await expect(grafico.locator('.lectura-titulo')).toContainText(`${nombre} de ${anio}`)

  await grafico.locator('.mobility-chart').hover()
  await expect(page.locator('.data-table tr[data-leido]')).toHaveCount(1)
  await grafico.locator('.mobility-chart').click()
  await expect(page.locator('.data-table tr[data-fijo]')).toHaveCount(1)
})

test('recorrer la planilla con el gráfico arriba no mueve las filas: el toque abre el mes que se señaló', async ({ page }) => {
  // Cada mes trae datos distintos, y la lectura del gráfico no puede cambiar de alto.
  await calculateLiquidation(page, liquidationExamples.galleta)
  const resultado = page.getByRole('region', { name: 'Resultado de liquidación' })
  await resultado.getByRole('button', { name: 'Todas las columnas' }).click()
  const filas = resultado.locator('.data-table tr[data-mes]')
  await filas.first().scrollIntoViewIfNeeded()
  const lugar = async () => filas.first().evaluate((fila) => Math.round(fila.getBoundingClientRect().y + window.scrollY))
  await filas.first().hover()
  const alto = await lugar()
  for (let i = 1; i < await filas.count(); i += 1) {
    await filas.nth(i).hover()
    expect(await lugar()).toBe(alto)
  }
  await resultado.getByRole('button', { name: 'Ver detalle de 04/2024' }).click()
  await expect(page.getByRole('dialog', { name: '04/2024' })).toBeVisible()
})
