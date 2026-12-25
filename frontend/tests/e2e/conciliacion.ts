import ejemplo from '../../../contracts/ejemplos/conciliacion.solicitud.json' with { type: 'json' }
import { expect, type Page } from './fixtures'

/** Abre el caso del ejemplo de T-190, carga el detalle del beneficio y compara. Devuelve la respuesta de la API. */
export async function compararConAnses(page: Page) {
  const { haber_inicial: caso, detalle_beneficio: detalle } = ejemplo.value
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-ficticio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(caso)),
  })
  await page.getByRole('link', { name: 'Comparar con lo que otorgó ANSES' }).click()
  // La primera vez, el servidor de desarrollo compila la pantalla.
  await expect(page.getByRole('heading', { name: 'Comparar con ANSES', level: 1 })).toBeVisible({ timeout: 20_000 })

  const datos = {
    'Haber inicial': detalle.haber_inicial, PBU: detalle.pbu, PC: detalle.pc, PAP: detalle.pap,
    'Promedio de remuneraciones': detalle.promedio_dependencia, 'Años de la PC': String(detalle.anios_pc), 'Años de la PAP': String(detalle.anios_pap),
  }
  for (const [campo, valor] of Object.entries(datos)) await page.getByLabel(campo, { exact: true }).fill(valor)
  await page.locator('summary').filter({ hasText: 'Mes de alta y fecha de cese del documento' }).click()
  await page.getByLabel('Mes de alta', { exact: true }).fill(detalle.periodo_alta)
  await page.getByLabel('Fecha de cese', { exact: true }).fill(detalle.fecha_cese)
  await page.locator('summary').filter({ hasText: 'Los meses, desde una planilla' }).click()
  // Como se copian de una planilla: columnas separadas por tabulador.
  await page.getByLabel('Pegá las filas').fill(detalle.meses.map((m) => [m.periodo, m.remuneracion, m.coeficiente, m.actualizada].join('\t')).join('\n'))
  await page.getByRole('button', { name: 'Agregar las filas pegadas' }).click()
  await expect(page.getByText('35 meses cargados')).toBeVisible()

  const respuesta = page.waitForResponse((r) => r.url().endsWith('/v1/conciliacion') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar con ANSES' }).click()
  const recibida = await respuesta
  expect(recibida.request().postDataJSON()).toEqual(ejemplo.value)
  return recibida
}

/** Lo que se ve con el resultado del ejemplo, y que cambiar un dato lo deja desactualizado. */
export async function revisarLaComparacion(page: Page) {
  await expect(page.getByRole('heading', { name: 'Iusia calcula más que lo que otorgó ANSES' })).toBeFocused()
  await expect(page.getByRole('region', { name: 'De dónde sale la diferencia' }).getByRole('listitem').first()).toContainText('+$ 20.838,89')
  const tabla = page.getByRole('table', { name: /^Cada mes en las dos cuentas/ })
  await expect(tabla.getByRole('row')).toHaveCount(3)
  await page.getByRole('button', { name: 'Ver el mes' }).nth(1).click()
  await expect(tabla.getByRole('row')).toHaveCount(2)
  await expect(tabla.getByRole('row').nth(1)).toContainText('06/2025')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('radio', { name: /^Diferencia pendiente/ }).check()
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.getByLabel('Años de la PAP', { exact: true }).fill('32')
  await expect(page.getByText('Esta comparación quedó desactualizada')).toBeVisible()
  await expect(page.getByText(/^La decisión «Diferencia pendiente» es de una comparación anterior/)).toBeVisible()
}
