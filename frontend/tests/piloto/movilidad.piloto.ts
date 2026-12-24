import type { Page } from '@playwright/test'
import { caso, esperado, expect, ingresar, pesos, test, type Recorrido } from './pasos'

type Movimiento = { haber_final: string }
type Juicio = { alta: string; hasta: string; haber_judicial: string; cobrado_al_alta: string; reclamo: string; liquidacion: string; pagos?: { fecha: string; monto: string }[] }
type Liquidacion = { totales: Record<string, string>; prescripcion: { periodo_desde: string } }

const resultado = (page: Page) => page.getByRole('region', { name: 'Resultado de liquidación' })

/** Los tres pasos de Liquidación. Los campos que llegan puestos de otra pantalla no se vuelven a escribir. */
async function liquidar(r: Recorrido, j: Juicio) {
  const { page } = r
  await r.campo(/^Período de alta/, j.alta, 'alta')
  await r.campo(/^Haber inicial judicial/, j.haber_judicial, 'haber')
  await r.campo(/^Fecha del reclamo/, j.reclamo, 'reclamo')
  await r.campo(/^Fecha de liquidación/, j.liquidacion, 'liquidacion')
  await r.continuar()
  await r.campo(/^Haber que otorgó ANSES al alta/, j.cobrado_al_alta, 'cobrado')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  if (j.pagos) {
    await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
    for (const [i, pago] of j.pagos.entries()) {
      await page.getByRole('button', { name: 'Agregar pago a cuenta' }).click()
      await r.campo(`Fecha del pago ${i + 1}`, pago.fecha)
      await r.campo(`Importe pagado ${i + 1}`, pago.monto)
    }
    await page.getByRole('radio', { name: /^General: 3 %/ }).check()
  }
  const [liquidacion] = await r.calcular<Liquidacion>('Calcular liquidación', 'liquidacion')
  await expect(resultado(page)).toBeVisible()
  return liquidacion
}

function comparar(r: Recorrido, e: Record<string, string>, l: Liquidacion) {
  for (const [dato, deberia] of Object.entries(e)) {
    r.comparar(dato.replaceAll('_', ' '), deberia, dato === 'primer_mes' ? l.prescripcion.periodo_desde : l.totales[dato])
  }
}

for (const id of ['M1', 'M2']) {
  test(`${id} · movilidad`, async ({ page, recorrido }) => {
    const r = await recorrido(id)
    const datos = caso<{ haber: string; base: string; hasta: string; tramo?: { desde: string; hasta: string; formula: string } }>(id)
    const e = esperado(id)
    await ingresar(page, '/movilidad')
    await r.campo(/^Haber de partida/, datos.haber)
    await r.campo(/^Período base/, datos.base)
    await r.campo(/^Período final/, datos.hasta)
    if (datos.tramo) {
      await page.getByRole('button', { name: 'Agregar tramo' }).click()
      const tramo = page.getByRole('group', { name: 'Tramo 1', exact: true })
      await r.escribir(tramo.getByLabel(/^Desde/), datos.tramo.desde)
      await r.escribir(tramo.getByLabel(/^Hasta/), datos.tramo.hasta)
      await r.escribir(tramo.getByLabel(/^Fórmula indicada/), datos.tramo.formula)
    }
    const respuestas = await r.calcular<Movimiento>('Calcular movilidad', 'movilidad', datos.tramo ? 2 : 1)
    const finales = respuestas.map((m) => m.haber_final)
    r.comparar('legal', e.legal, finales.find((h) => h === e.legal) ?? finales[0])
    if (datos.tramo) r.comparar('con la sentencia', e.judicial, finales.find((h) => h !== e.legal))
    for (const importe of Object.values(e)) await expect(page.getByRole('main')).toContainText(pesos(importe))
    await r.guardar()
    await r.reabrir([{ pantalla: 'Movilidad', importes: Object.values(e).map(pesos) }])
  })
}

for (const id of ['M3', 'M4']) {
  test(`${id} · liquidación`, async ({ page, recorrido }) => {
    const r = await recorrido(id)
    const e = esperado(id)
    await ingresar(page, '/liquidacion')
    comparar(r, e, await liquidar(r, caso<Juicio>(id)))
    await expect(resultado(page)).toContainText(pesos(e.neto ?? e.total))
    await r.guardar()
    await r.reabrir([{ pantalla: 'Liquidación de sentencias', importes: [e.capital, e.intereses, e.neto ?? e.total].map(pesos) }])
  })
}

test('M5 · de la carga a la comparación', async ({ page, recorrido }) => {
  const r = await recorrido('M5')
  const datos = caso<{ movilidad_hasta: string; liquidacion: Juicio }>('M5')
  const e = esperado<{ haber_inicial: string; movilidad: string; liquidacion: Record<string, string> }>('M5')
  await ingresar(page, '/caso')
  await r.cargar()
  const [haber] = await r.calcular<{ haber_inicial: string }>('Calcular haber inicial', 'haber-inicial')
  r.comparar('haber', e.haber_inicial, haber.haber_inicial)

  await page.getByRole('main').getByRole('link', { name: 'Proyectar con movilidad' }).click()
  await r.campo(/^Haber de partida/, e.haber_inicial, 'haber')
  await r.campo(/^Período base/, datos.alta, 'alta')
  await r.campo(/^Período final/, datos.movilidad_hasta)
  const [movilidad] = await r.calcular<Movimiento>('Calcular movilidad', 'movilidad')
  r.comparar('movilidad', e.movilidad, movilidad.haber_final)

  await page.getByRole('main').getByRole('link', { name: 'Liquidar la sentencia' }).click()
  comparar(r, e.liquidacion, await liquidar(r, { ...datos.liquidacion, alta: datos.alta, haber_judicial: e.haber_inicial }))

  await r.ir('Comparar escenarios')
  await r.campo(/^Fecha del reclamo administrativo/, datos.liquidacion.reclamo, 'reclamo')
  await r.campo(/^Fecha de liquidación/, datos.liquidacion.liquidacion, 'liquidacion')
  const [comparativo] = await r.calcular<{ escenarios: { totales: { total: string } }[] }>('Comparar escenarios', 'comparativo')
  // Contra lo cobrado que está en Liquidación, el cálculo legal tiene que dar el mismo retroactivo que la liquidación.
  r.comparar('comparación', e.liquidacion.total, comparativo.escenarios[0].totales.total)
  await expect(page.getByRole('region', { name: 'Escenarios', exact: true })).toBeVisible()

  await r.guardar()
  await r.reabrir([
    { pantalla: 'Haber inicial', importes: [pesos(e.haber_inicial)] },
    { pantalla: 'Movilidad', importes: [pesos(e.movilidad)] },
    { pantalla: 'Comparar escenarios', importes: [pesos(e.liquidacion.total)] },
    { pantalla: 'Liquidación de sentencias', importes: [pesos(e.liquidacion.total)] },
  ])
})
