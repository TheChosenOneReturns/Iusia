import { expect, type Page } from './fixtures'
import comparativoPedido from '../../../contracts/ejemplos/comparativo-docente.solicitud.json' with { type: 'json' }
import liquidacionPedido from '../../../contracts/ejemplos/liquidacion-docente.solicitud.json' with { type: 'json' }
import docentePedido from '../../../contracts/ejemplos/movilidad-docente.solicitud.json' with { type: 'json' }
import magistradoPedido from '../../../contracts/ejemplos/movilidad-magistrado.solicitud.json' with { type: 'json' }

/**
 * Recorridos de T-126 (#349) con los ejemplos de T-124: la movilidad propia de un régimen especial. Los usan
 * `movilidadEspecial.spec.ts` (Prism) y `movilidadEspecial.integration.ts` (FastAPI). Cada uno carga los datos como
 * una persona, calcula y devuelve la respuesta de la API.
 */
type Fila = { periodo: string; monto: string }

const pesos = (monto: string) => `$ ${monto.replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
const mesAnio = (periodo: string) => periodo.split('-').reverse().join('/')

/** Pega filas «MM/AAAA, importe» en la planilla con ese título, como se copian de Excel. */
async function pegar(page: Page, titulo: string, filas: Fila[]) {
  const planilla = page.locator('details.planilla').filter({ hasText: titulo })
  await planilla.locator('summary').click()
  await planilla.getByLabel('Pegá las filas').fill(filas.map(({ periodo, monto }) => `${mesAnio(periodo)}\t${pesos(monto).slice(2)}`).join('\n'))
  await planilla.getByRole('button', { name: 'Agregar las filas pegadas' }).click()
  await expect(planilla.getByRole('status')).toContainText(filas.length === 1 ? 'Se agregó 1 fila' : `Se agregaron ${filas.length} filas`)
}

export const pegarCargo = (page: Page, filas: Fila[]) => pegar(page, 'La remuneración del cargo, desde una planilla', filas)

async function calcular(page: Page, ruta: string, boton: string, especial: (cuerpo: Record<string, unknown>) => boolean) {
  const esperando = page.waitForResponse((respuesta) =>
    respuesta.url().endsWith(ruta) && respuesta.request().method() === 'POST' && especial(respuesta.request().postDataJSON()))
  await page.getByRole('button', { name: boton, exact: true }).click()
  return esperando
}

async function elegirRegimen(page: Page, regimen: string) {
  const bloque = page.locator('details').filter({ has: page.getByText('Movilidad de un régimen especial', { exact: true }) })
  await bloque.locator(':scope > summary').click()
  await page.getByLabel(/^Régimen del haber/).selectOption(regimen)
}

/** Movilidad del docente o del magistrado, cargada a mano. Antes, sin la serie del cargo no se calcula. */
export async function moverRegimen(page: Page, cual: 'docente' | 'magistrado') {
  const pedido = cual === 'docente' ? docentePedido.value : magistradoPedido.value
  const especial: { regimen: string; haber_general_inicial: string; haber_regimen_inicial?: string; remuneraciones_cargo: Fila[] } = pedido.regimen_especial
  await page.goto('/movilidad')
  await page.getByLabel(/^Haber de partida/).fill(pedido.haber)
  await page.getByLabel(/^Período base/).fill(pedido.periodo_base)
  await page.getByLabel(/^Período final/).fill(pedido.periodo_hasta)
  await elegirRegimen(page, especial.regimen)
  await page.getByLabel(/^Haber general en el período base/).fill(especial.haber_general_inicial)
  await expect(page.getByLabel(/^Haber del régimen en el período base/)).toHaveCount(especial.haber_regimen_inicial ? 1 : 0)
  if (especial.haber_regimen_inicial) await page.getByLabel(/^Haber del régimen en el período base/).fill(especial.haber_regimen_inicial)
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await expect(page.getByRole('group', { name: /^Cargá la remuneración del cargo/ })).toBeFocused()
  await pegarCargo(page, especial.remuneraciones_cargo)

  const respuesta = await calcular(page, '/v1/movilidad', 'Calcular movilidad', (cuerpo) => 'regimen_especial' in cuerpo)
  expect(respuesta.request().postDataJSON()).toEqual(pedido)
  await expect(page.getByRole('heading', { name: 'Con la movilidad general' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Con la movilidad del régimen' })).toBeVisible()
  return respuesta
}

export const tablaDelRegimen = (page: Page) => page.getByRole('table', { name: /haber del régimen, haber general/ })

/** Liquidación de la docente del ejemplo: los dos primeros pasos, con la serie del cargo y lo cobrado pegados. */
export async function liquidarDocente(page: Page) {
  const pedido = liquidacionPedido.value
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill(pedido.periodo_alta)
  await page.getByLabel(/^Haber inicial judicial/).fill(pedido.haber_inicial_judicial)
  await page.getByLabel(/^Fecha del reclamo administrativo/).fill(pedido.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(pedido.fecha_liquidacion)
  await elegirRegimen(page, pedido.regimen_especial.regimen)
  await expect(page.getByRole('checkbox', { name: /inconstitucional el tope/ })).toBeDisabled()
  await page.getByLabel(/^Haber general en el alta/).fill(pedido.regimen_especial.haber_general_inicial)
  await pegarCargo(page, pedido.regimen_especial.remuneraciones_cargo)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText(/ANSES mueve el haber docente con el RIPDOC/)).toBeVisible()
  await pegar(page, 'Desde una planilla', pedido.cobrado)
  const respuesta = await calcular(page, '/v1/liquidacion', 'Calcular liquidación', (cuerpo) => 'regimen_especial' in cuerpo)
  const { cobrado, regimen_especial, haber_inicial_judicial, fecha_liquidacion } = pedido
  expect(respuesta.request().postDataJSON()).toMatchObject({ cobrado, regimen_especial, haber_inicial_judicial, fecha_liquidacion })
  await expect(page.getByRole('heading', { name: 'Cómo sale el haber de cada mes' })).toBeVisible()
  return respuesta
}

/** El caso docente del comparativo, abierto como solicitud guardada y calculado. */
export async function abrirDocente(page: Page) {
  await page.goto('/inicio')
  const haber = page.waitForResponse((respuesta) => respuesta.url().endsWith('/v1/haber-inicial') && respuesta.request().method() === 'POST')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'docente.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(comparativoPedido.value.haber_inicial)),
  })
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
  return haber
}

/** Compara con la serie del cargo. La del cese, que el caso ya tiene, se ofrece para empezar. */
export async function compararDocente(page: Page) {
  const pedido = comparativoPedido.value
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByText(/el retroactivo no es el que se reclamaría/)).toBeVisible()
  await page.getByLabel(/^Fecha del reclamo administrativo/).fill(pedido.fecha_reclamo)
  await page.getByLabel(/^Fecha de liquidación/).fill(pedido.fecha_liquidacion)
  await pegarCargo(page, pedido.remuneraciones_cargo)
  const respuesta = await calcular(page, '/v1/comparativo', 'Comparar escenarios', () => true)
  expect(respuesta.request().postDataJSON()).toEqual(pedido)
  return respuesta
}

/** «Liquidar este escenario» del régimen: llega a Liquidación con el régimen y la serie ya cargados. */
export async function liquidarEscenarioDelRegimen(page: Page) {
  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('Movilidad del régimen especial', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByLabel(/^Régimen del haber/)).toHaveValue('docente')
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('1148000.00')
  await expect(page.locator('#liquidacion-especial-cargo-periodo-0')).toHaveValue('2025-06')
}
