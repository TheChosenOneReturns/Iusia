import { expect, type Page } from './fixtures'
import solicitud from '../../../contracts/ejemplos/haber-inicial-monedas.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

// T-239: el ejemplo de T-237, cargado desde la pantalla con cada sueldo en la moneda de su época. Datos ficticios.

const caso = solicitud.value

const pegar = (nombre: string, filas: string[]) => ({ name: `${nombre}.csv`, mimeType: 'text/csv', buffer: Buffer.from(filas.join('\n')) })

/** Hasta el paso de las remuneraciones, con el origen mensual. */
async function hastaLasRemuneraciones(page: Page) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(caso.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(caso.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(caso.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(caso.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()
  const [propio, ley24476, ley27705] = caso.servicios
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles(pegar('servicios', [
    'desde;hasta;tipo;con_aportes;moratoria',
    `${propio.desde};${propio.hasta};dependencia;sí;no`,
    ...[ley24476, ley27705].map(({ desde, hasta }) => `${desde};${hasta};autonomo;sí;sí`),
  ]))
  await page.getByRole('button', { name: /^Mostrar servicios/ }).click()
  for (const [index, regimen] of [[2, 'ley_24476'], [3, 'ley_27705']] as const) {
    await page.getByRole('group', { name: `Servicio ${index}`, exact: true }).getByLabel(/^Régimen de la moratoria/).selectOption(regimen)
  }
  await page.getByRole('button', { name: 'Continuar' }).click()
}

const moneda = (page: Page, n: number) => page.getByLabel(`Moneda de la remuneración ${n}`, { exact: true })

/** Pega los importes como están en los recibos, sin decir la moneda, y la elige en la pantalla. */
export async function cargarLosSueldosDeSuEpoca(page: Page) {
  await hastaLasRemuneraciones(page)
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles(pegar('sueldos', [
    'periodo;monto', ...caso.remuneraciones.map(({ periodo, monto }) => `${periodo};${monto}`),
  ]))
  await expect(page.getByText('Hay 7 remuneraciones anteriores a 1992 y van en pesos')).toBeVisible()
  await page.getByRole('button', { name: 'Usar la moneda de cada mes' }).click()
  await expect(page.getByText('anteriores a 1992 y van en pesos')).toHaveCount(0)
  await expect(moneda(page, 1)).toHaveValue('pesos_ley')
  await expect(moneda(page, 2)).toHaveValue('pesos_argentinos')
  await expect(moneda(page, 7)).toHaveValue('australes')
  // Desde 1992 no hay nada que elegir.
  await expect(moneda(page, 8)).toHaveCount(0)

  // En junio de 1985 hay dos: la pantalla no elige sola.
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(moneda(page, 4)).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Elegí la moneda: en junio de 1985 cambió el día 15.').first()).toBeVisible()
  await moneda(page, 4).selectOption('australes')
}

/** Los mismos sueldos sin el aguinaldo: la planilla no lo separa. */
export const sinAguinaldo = {
  ...caso,
  remuneraciones: caso.remuneraciones.map(({ periodo, monto, ...resto }) =>
    ({ periodo, monto, tipo: 'dependencia', ...('moneda' in resto ? { moneda: resto.moneda } : {}) })),
}
