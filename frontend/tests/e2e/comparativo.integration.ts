import simulacion from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/comparativo.solicitud.json' with { type: 'json' }
import { expect, test } from './fixtures'

// T-72 contra FastAPI: el caso del ejemplo del contrato (cese 08/2015, 120 remuneraciones) abierto como solicitud
// guardada, comparado con fechas y liquidado con el escenario que más paga. Los importes son los del ejemplo dorado.
test('compara los escenarios con el backend real y Liquidación reproduce el total', async ({ page }) => {
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-2015.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await page.waitForURL('**/haber-inicial')
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()

  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('120 remuneraciones')
  await page.getByLabel(/^Fecha del reclamo administrativo/).fill('2026-03-31')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  const comparacion = page.waitForResponse((response) => response.url().endsWith('/v1/comparativo') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const respuesta = await comparacion
  expect(respuesta.status()).toBe(200)
  expect(respuesta.request().postDataJSON()).toMatchObject({ fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30' })

  await expect(page.getByRole('region', { name: 'El escenario que más paga' })).toContainText('ISBIC y Ley 27.426 en 2020')
  await page.getByText('Ver los escenarios en una tabla').click()
  const tabla = page.getByRole('table', { name: 'Escenarios' })
  await expect(tabla.getByRole('row', { name: /^Cálculo legal/ })).toContainText('$ 0,00')
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 en 2020/ })).toContainText('$ 4.713.524,48')
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 hasta 06\/2024/ })).toContainText('$ 2.842.680,33')

  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('ISBIC y Ley 27.426 en 2020', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('7854.64')
  await page.getByRole('button', { name: 'Continuar' }).click()
  // El haber que sugiere es el inicial que calculó Iusia ($ 7.106,29): el mismo con que el comparativo estimó lo cobrado.
  await expect(page.getByLabel(/^Haber que otorgó ANSES al alta/)).toHaveValue('7106.29')
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  const liquidacion = page.waitForResponse((response) => response.url().endsWith('/v1/liquidacion') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  expect((await liquidacion).status()).toBe(200)
  await expect(page.getByRole('region', { name: 'Resultado de liquidación' })).toContainText('4.713.524,48')
})

// E1-01. La simulación reabierta debe conservar la misma solicitud que produjo el haber.
test('retoma la simulación guardada en Casos y pasa el escenario a Liquidación', async ({ page }) => {
  await page.goto('/casos')
  await page.getByRole('button', { name: 'Abrir Pérez Ficticio, Juan' }).click()
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('modo simulación')

  const comparacion = page.waitForResponse((r) => r.url().endsWith('/v1/comparativo') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const respuesta = await comparacion
  expect(respuesta.request().postDataJSON()).toEqual({ haber_inicial: simulacion.value })
  expect(respuesta.status()).toBe(200)
  const datos = await respuesta.json()
  expect(datos.periodo_alta).toBe(simulacion.value.periodo_alta)
  await expect(page.getByText(/Tu caso tiene alta en/)).toHaveCount(0)
  const detalle = page.locator('details.comparativo-detalle').first()
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue(datos.periodo_alta)
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue(datos.escenarios[0].haber_inicial)
})

// E3-01 contra FastAPI real: 1, 2 (con cambio de base), 8 escenarios válidos y 9.º rechazado (422 en API / bloqueado en UI).
test('edita escenarios, cambia la base estimada y respeta el límite de 8 contra FastAPI', async ({ page, request }) => {
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-2015.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await page.waitForURL('**/haber-inicial')
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.getByLabel(/^Fecha del reclamo administrativo/).fill('2026-03-31')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')

  // Parte de la propuesta automática.
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('region', { name: 'Escenarios', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Duplicar o editar estos escenarios' }).click()
  await expect(page.getByText('4 de 8 escenarios')).toBeVisible()

  // Deja 2 escenarios (con confirmación de eliminación) y mueve ISBIC al 1.º lugar (cambia la base estimada).
  await page.getByRole('button', { name: 'Quitar escenario ISBIC y Ley 27.426 hasta 06/2024' }).click()
  await page.getByRole('region', { name: 'Confirmar eliminación de ISBIC y Ley 27.426 hasta 06/2024' })
    .getByRole('button', { name: 'Confirmar eliminación' }).click()
  await page.getByRole('button', { name: 'Quitar escenario ISBIC y Ley 27.426 en 2020' }).click()
  await page.getByRole('region', { name: 'Confirmar eliminación de ISBIC y Ley 27.426 en 2020' })
    .getByRole('button', { name: 'Confirmar eliminación' }).click()
  const lista = page.getByRole('list', { name: 'Lista de escenarios personalizados' })
  await lista.getByRole('listitem').nth(1).getByRole('button', { name: 'Usar como base' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Reemplazaste la base estimada/ })).toBeVisible()

  const respDos = page.waitForResponse((r) => r.url().endsWith('/v1/comparativo') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const r2 = await respDos
  expect(r2.status()).toBe(200)
  const d2 = await r2.json()
  expect(d2.escenarios.map((e: { nombre: string }) => e.nombre)).toEqual(['ISBIC hasta 02/2009', 'Cálculo legal'])
  // Al ser ISBIC la nueva base estimada, ese escenario da $ 0,00 de retroactivo.
  expect(d2.escenarios[0].totales.total).toBe('0.00')
  await expect(page.getByText(/estimado con «ISBIC hasta 02\/2009»/)).toBeVisible()

  // Lleva a 1 escenario y comprueba 200 OK.
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.getByRole('button', { name: 'Quitar escenario Cálculo legal' }).click()
  await page.getByRole('region', { name: 'Confirmar eliminación de Cálculo legal' })
    .getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(page.getByText('1 de 8 escenarios')).toBeVisible()
  const respUno = page.waitForResponse((r) => r.url().endsWith('/v1/comparativo') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  expect((await respUno).status()).toBe(200)

  // Sube a 8 escenarios: válido en backend y UI deshabilita agregar/duplicar.
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  for (let i = 0; i < 7; i += 1) {
    await page.getByRole('button', { name: 'Agregar escenario' }).click()
  }
  await expect(page.getByText('8 de 8 escenarios')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar escenario' })).toBeDisabled()
  await expect(page.getByText(/Alcanzaste el máximo de 8 escenarios/)).toBeVisible()
  const respOcho = page.waitForResponse((r) => r.url().endsWith('/v1/comparativo') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const r8 = await respOcho
  expect(r8.status()).toBe(200)
  expect((await r8.json()).escenarios).toHaveLength(8)

  // Una novena alternativa es rechazada con 422 por FastAPI.
  const respNueve = await request.post('http://localhost:8000/v1/comparativo', {
    data: {
      haber_inicial: solicitud.value.haber_inicial,
      fecha_reclamo: '2026-03-31',
      fecha_liquidacion: '2026-11-30',
      escenarios: Array.from({ length: 9 }, (_, i) => ({ nombre: `Alt ${i + 1}` })),
    },
  })
  expect(respNueve.status()).toBe(422)
})

// E3-01 con cobrado informado: reordenar no cambia los importes de cada escenario.
test('con cobrado informado, reordenar escenarios conserva los importes', async ({ page, request }) => {
  const mov = await request.post('http://localhost:8000/v1/movilidad', {
    data: { haber: '7106.29', periodo_base: '2015-09', periodo_hasta: '2026-11' },
  })
  const movJson = await mov.json()
  const cobrado = [
    { periodo: '2015-09', monto: '7106.29' },
    ...movJson.meses.map((m: { periodo: string; haber: string }) => ({ periodo: m.periodo, monto: m.haber })),
  ]
  const baseBody = {
    haber_inicial: solicitud.value.haber_inicial,
    fecha_reclamo: '2026-03-31',
    fecha_liquidacion: '2026-11-30',
    cobrado,
  }
  const legal = { nombre: 'Legal', criterio_actualizacion: 'oficial', tope_haber_maximo: true, tramos_sentencia: [] }
  const isbic = { nombre: 'ISBIC', criterio_actualizacion: 'judicial_isbic', tope_haber_maximo: true, tramos_sentencia: [] }

  const r1 = await (await request.post('http://localhost:8000/v1/comparativo', { data: { ...baseBody, escenarios: [legal, isbic] } })).json()
  const r2 = await (await request.post('http://localhost:8000/v1/comparativo', { data: { ...baseBody, escenarios: [isbic, legal] } })).json()
  expect(r1.cobrado).toBe('informado')
  expect(r2.cobrado).toBe('informado')
  expect(r1.escenarios.find((e: { nombre: string }) => e.nombre === 'ISBIC').totales)
    .toEqual(r2.escenarios.find((e: { nombre: string }) => e.nombre === 'ISBIC').totales)
  expect(r1.escenarios.find((e: { nombre: string }) => e.nombre === 'Legal').totales)
    .toEqual(r2.escenarios.find((e: { nombre: string }) => e.nombre === 'Legal').totales)
  expect(r2.escenarios.map((e: { nombre: string }) => e.nombre)).toEqual(['ISBIC', 'Legal'])
  await page.goto('/inicio')
})
