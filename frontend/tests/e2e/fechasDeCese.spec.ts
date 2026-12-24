import solicitud from '../../../contracts/ejemplos/fechas-de-cese.solicitud.json' with { type: 'json' }
import { expect, test } from './fixtures'

// T-99 contra Prism: del haber con remuneraciones mes a mes a «¿Conviene cesar otro mes?».
// Prism devuelve siempre el ejemplo dorado (contracts/ejemplos/fechas-de-cese.resultado.json).
test('compara las fechas de cese del caso y destaca la que más paga', async ({ page }) => {
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-ficticio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()

  // El módulo llega plegado (#411).
  await page.getByRole('button', { name: /^¿Conviene cesar otro mes\?/ }).click()
  const seccion = page.getByRole('region', { name: '¿Conviene cesar otro mes?' })
  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/haber-inicial/fechas-de-cese') && request.method() === 'POST')
  await seccion.getByRole('button', { name: 'Comparar fechas de cese' }).click()
  // Sin rango: viaja solo el caso, y la API propone los 12 meses que terminan en el del cese.
  expect(Object.keys((await pedido).postDataJSON())).toEqual(['haber_inicial'])

  await expect(seccion.getByRole('heading', { name: 'Conviene cesar el 31/08/2026' })).toBeVisible()
  // Las fechas se recorren con las flechas; arriba se lee cada una.
  const fechas = seccion.getByRole('slider', { name: 'Fecha de cese para mirar' })
  await expect(fechas).toHaveAttribute('aria-valuetext', /31\/08\/2026.*Es la que más paga/)
  await fechas.press('ArrowRight')
  await expect(fechas).toHaveAttribute('aria-valuetext', /30\/09\/2026/)
  await seccion.getByText('Ver las fechas en una tabla').click()
  const tabla = seccion.getByRole('table', { name: /llevado a 12\/2026/ })
  await expect(tabla.getByRole('row')).toHaveCount(9)
  await expect(tabla.getByRole('row', { name: /La que más paga/ })).toContainText('+$ 29.975,15')
  await expect(tabla.getByRole('row', { name: /La cargada/ })).toContainText('27/11/2026')
  await expect(seccion.getByText('Qué se compara')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
