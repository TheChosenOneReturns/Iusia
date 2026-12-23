import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'
import haberSolicitud from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

const API = 'http://localhost:8000/v1/liquidacion'

test('verifica serie mixta, SAC, suplemento, subsidios, pagos, piso $ 0, INSSJP y Entrega con FastAPI real', async ({ page }) => {
  // Arrancamos cargando el haber inicial para que el expediente tenga 2 resultados y habilite /entrega.
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'haber-inicial.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(haberSolicitud.value)),
  })
  await expect(page.getByText('Solicitud abierta: haber-inicial.json')).toBeVisible()
  // Inicio pasa solo al resultado: hacer clic en «Ver resultado» compite con esa transición.
  await page.waitForURL('**/haber-inicial')
  await page.locator('html:not([data-nav-direction])').waitFor()
  await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()

  await page.locator('a[href="/liquidacion"]').first().click()
  await expect(page.getByRole('form', { name: 'Datos de la sentencia' })).toBeVisible()

  await page.getByLabel(/^Período de alta/).fill('2026-01')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByLabel(/^Haber inicial judicial/).fill('500000')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('checkbox', { name: /^El suplemento del art\. 125 bis/ }).check()
  await page.getByRole('checkbox', { name: /^Subsidios o bonos/ }).check()
  await page.getByRole('checkbox', { name: /^El fallo computa los subsidios y bonos/ }).check()

  // Cargamos 2026-05 (con suplemento y subsidios) y 2026-07 (cobrado > reajustado para piso $ 0) via CSV,
  // y 2026-06 + 2026-08 via Completar con movilidad -> serie mixta real con SAC en junio.
  const csv = [
    'periodo;monto;suplemento;subsidios',
    '2026-05;393174.10;15000;20000',
    '2026-07;900000.00;0;0',
  ].join('\n')
  await (await archivoDePlanilla(page, 'haberes')).setInputFiles({
    name: 'mixta.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  })
  await expect(page.getByRole('region', { name: 'Estado de la serie de cobros' })).toContainText('Serie incompleta (no documentada)')

  // Completar meses faltantes con movilidad (2026-06 y 2026-08).
  await page.getByRole('radio', { name: /^Desde el haber del alta/ }).check()
  await page.getByLabel(/^Haber que otorgó ANSES al alta/).fill('350000')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByRole('region', { name: 'Estado de la serie de cobros' })).toContainText('Serie mixta (cobros e importes estimados)')

  // Vamos a ajustes opcionales: pago reconocido + pago a cuenta + aporte INSSJP.
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
  await page.getByRole('button', { name: 'Agregar pago reconocido' }).click()
  await page.getByLabel(/^Mes del pago 1/).fill('2026-06')
  await page.getByLabel(/^Monto reconocido 1/).fill('10000')
  await page.getByLabel(/^Concepto del pago 1/).fill('Pago parcial junio')

  await page.getByRole('button', { name: 'Agregar pago a cuenta' }).click()
  await page.getByLabel(/^Fecha del pago 1/).fill('2026-06-15')
  await page.getByLabel(/^Importe pagado 1/).fill('50000')
  await page.getByLabel(/^Concepto 1 \(opcional\)/).fill('Anticipo sentencia')
  await expect(page.getByText('Revisá posibles descuentos duplicados')).toBeVisible()

  await page.getByRole('radio', { name: /^General: 3 %/ }).check()

  const responsePromise = page.waitForResponse((response) =>
    response.url() === API && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const response = await responsePromise
  expect(response.status()).toBe(200)
  const data = await response.json()

  // Verificaciones sobre la respuesta real del motor FastAPI.
  const julio = data.meses.find((m: { periodo: string }) => m.periodo === '2026-07')
  expect(julio.diferencia).toBe('0.00')
  expect(julio.interes).toBe('0.00')
  expect(data.trazabilidad.some((p: { paso: string; formula: string }) => p.paso === 'Diferencias de aguinaldo' && p.formula.includes('suplemento'))).toBe(true)
  expect(data.imputacion_pagos.pagos).toHaveLength(1)
  expect(data.totales.aporte_inssjp).toBeTruthy()

  // Verificaciones en la UI de resultado.
  const result = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(result.getByText('Cobros mixtos (con estimación)')).toBeVisible()
  await result.getByRole('button', { name: 'Todas las columnas' }).click()
  await expect(result.getByRole('columnheader', { name: 'Origen del cobro' })).toBeVisible()
  const table = result.getByRole('table', { name: 'Importes de la liquidación por mes' })
  await expect(table.getByRole('row', { name: /07\/2026/ })).toContainText('Cobrado superior (piso $ 0)')
  const conceptos = result.getByRole('region', { name: 'Control de conceptos y descuentos' })
  await expect(conceptos).toContainText('Aguinaldo (SAC)')
  await expect(conceptos).toContainText('cajas provinciales')

  // Descarga Excel válida.
  const downloadPromise = page.waitForEvent('download')
  await result.getByRole('button', { name: 'Entregar', exact: true }).click()
  await result.getByRole('button', { name: 'Descargar Excel' }).click()
  const download = await downloadPromise
  expect((await readFile(await download.path())).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))

  // Propagación real a /entrega con Haber inicial + Liquidación en memoria.
  await result.getByRole('button', { name: 'Entregar', exact: true }).click()
  await result.getByRole('button', { name: 'Entregar el expediente' }).click()
  const panel = page.getByRole('dialog', { name: 'Entregar' })
  await expect(panel).toBeVisible()
  await panel.getByRole('radio', { name: 'Expediente técnico' }).check()
  await panel.getByRole('button', { name: 'Ver el expediente para imprimir' }).click()
  await expect(page).toHaveURL(/\/entrega$/)
  const seccionLiquidacion = page.locator('#entrega-liquidacion')
  await expect(seccionLiquidacion.getByRole('heading', { name: 'Serie mixta (cobros e importes estimados)' })).toBeVisible()
  await seccionLiquidacion.getByRole('button', { name: 'Todas las columnas' }).click()
  await expect(seccionLiquidacion.getByRole('columnheader', { name: 'Origen del cobro' })).toBeVisible()
})

test('verifica contrato real de subsidios, límite 15/16 pagos a cuenta, excedente y huecos en FastAPI', async ({ request }) => {
  const baseBody = {
    periodo_alta: '2026-01',
    fecha_reclamo: '2026-02-10',
    fecha_liquidacion: '2026-11-30',
    haber_inicial_judicial: '500000.00',
    cobrado: [
      { periodo: '2026-05', monto: '393174.10', subsidios: '25000.00' },
      { periodo: '2026-06', monto: '403317.99', subsidios: '25000.00' },
    ],
  }

  // Subsidios: informados (false) vs descontados una vez (true).
  const resSinDesc = await request.post(API, { data: { ...baseBody, fallo_abarca_subsidios: false } })
  expect(resSinDesc.status()).toBe(200)
  const sinDesc = await resSinDesc.json()
  expect(sinDesc.meses[0].descuento_subsidios ?? '0.00').toBe('0.00')

  const resConDesc = await request.post(API, { data: { ...baseBody, fallo_abarca_subsidios: true } })
  expect(resConDesc.status()).toBe(200)
  const conDesc = await resConDesc.json()
  expect(conDesc.meses[0].descuento_subsidios).toBe('25000.00')
  expect(Number(conDesc.totales.capital)).toBeLessThan(Number(sinDesc.totales.capital))

  // 15 pagos a cuenta -> 200 OK; 16 -> 422.
  const quincePagos = Array.from({ length: 15 }, (_, idx) => ({
    fecha: `2026-07-${String(idx + 1).padStart(2, '0')}`,
    monto: '1000.00',
  }))
  const res15 = await request.post(API, { data: { ...baseBody, pagos_a_cuenta: quincePagos } })
  expect(res15.status()).toBe(200)
  expect((await res15.json()).imputacion_pagos.pagos).toHaveLength(15)

  const res16 = await request.post(API, {
    data: { ...baseBody, pagos_a_cuenta: [...quincePagos, { fecha: '2026-07-16', monto: '1000.00' }] },
  })
  expect(res16.status()).toBe(422)

  // Excedente cuando el pago a cuenta supera la deuda.
  const resExc = await request.post(API, {
    data: { ...baseBody, pagos_a_cuenta: [{ fecha: '2026-07-15', monto: '5000000.00' }] },
  })
  expect(resExc.status()).toBe(200)
  const exc = await resExc.json()
  expect(exc.imputacion_pagos.saldo).toBe('0.00')
  expect(Number(exc.imputacion_pagos.excedente)).toBeGreaterThan(0)

  // Hueco interno en cobrado -> 422.
  const resHueco = await request.post(API, {
    data: {
      ...baseBody,
      cobrado: [
        { periodo: '2026-05', monto: '393174.10' },
        { periodo: '2026-07', monto: '411989.33' },
      ],
    },
  })
  expect(resHueco.status()).toBe(422)
})
