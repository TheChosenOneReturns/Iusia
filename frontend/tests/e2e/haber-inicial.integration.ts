import { expect, test, type Page } from './fixtures'
import requestFixture from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import resultFixture from '../../../contracts/ejemplos/haber-inicial.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

const backend = 'http://localhost:8000'
const comparisonOption = 'Comparar criterio oficial y judicial ISBIC con esta historia laboral'

test('muestra el caso dorado y su trazabilidad contra FastAPI', async ({ page, request }) => {
  await expect(await request.get(backend + '/v1/salud')).toBeOK()
  const payload = requestFixture.value

  await page.goto('/caso')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeAttached()
  await page.getByLabel(/^Período de alta/).fill(payload.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(payload.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(payload.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(payload.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()

  const rows = payload.servicios.map(({ desde, hasta, tipo, con_aportes }) =>
    [desde, hasta, tipo, con_aportes ? 'sí' : 'no'].join(';'),
  )
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-dorados.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...rows].join('\n')),
  })
  await expect(page.getByRole('group', { name: `Servicio ${rows.length}`, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(payload.promedio_actualizado)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByRole('checkbox', { name: comparisonOption })).toHaveCount(0)

  const waitingForResult = page.waitForResponse((response) =>
    response.url() === backend + '/v1/haber-inicial' && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waitingForResult
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual(payload)
  expect(await response.json()).toEqual(resultFixture.value)

  await expect(page).toHaveURL('/haber-inicial')
  const total = page.getByRole('region', { name: 'Haber inicial bruto informado' })
  await expect(total).toContainText('$ 1.253.182,22')
  // La trazabilidad y las remuneraciones llegan plegadas (#411).
  await page.getByRole('button', { name: /Trazabilidad del cálculo/ }).click()
  const traceRegion = page.getByRole('region', { name: 'Trazabilidad del cálculo' })
  const trace = traceRegion.getByRole('list', { name: 'Pasos del cálculo' }).getByRole('listitem')
  await expect(trace).toHaveCount(resultFixture.value.trazabilidad.length)
  // v5: los pasos llegan plegados; la fórmula, la norma y su enlace, a un clic.
  await traceRegion.getByRole('button', { name: 'Expandir fórmulas' }).click()
  for (const [index, step] of resultFixture.value.trazabilidad.entries()) {
    await expect(trace.nth(index)).toContainText(step.formula)
    await expect(trace.nth(index)).toContainText(step.norma)
    if (step.fuente_url) {
      await expect(trace.nth(index).getByRole('link', { name: step.fuente })).toHaveAttribute('href', step.fuente_url)
    }
  }
  // B-12: los valores oficiales con que se hizo cada paso, con su mes y su norma.
  const basica = trace.filter({ hasText: 'Prestación Básica Universal (PBU)' })
  await expect(basica.getByRole('term')).toHaveText('11/2026')
  await expect(basica.getByRole('definition').first()).toHaveText('$ 203.182,22')
  await expect(basica.getByRole('link', { name: 'Res. ANSES 304/2026 art. 4' })).toHaveAttribute('href', /^https:/)
  await expect(trace.filter({ hasText: 'mín($ 2.988.765,82' }).getByRole('definition')).toHaveText(['$ 444.158,46', '$ 2.988.765,82'])
  // El menú queda por encima de la tarjeta del resultado: si algo lo tapara, Playwright no podría hacer clic.
  await page.getByRole('button', { name: 'Entregar', exact: true }).click()
  await page.getByRole('button', { name: 'Entregar el expediente' }).click()
  await expect(page.getByRole('dialog', { name: 'Entregar' })).toBeVisible()
})

async function prepareHistoricalComparison(page: Page) {
  await page.goto('/caso')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeAttached()
  await page.getByLabel(/^Período de alta/).fill('2015-09')
  await page.getByLabel(/^Fecha de cese/).fill('2015-08-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1950-03-15')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-2015.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([
      'desde;hasta;tipo;con_aportes',
      '1980-01-01;1994-07-14;dependencia;sí',
      '1994-07-15;2015-08-31;dependencia;sí',
    ].join('\n')),
  })
  await expect(page.getByRole('group', { name: 'Servicio 2' })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()

  const salaries = Array.from({ length: 120 }, (_, i) => {
    const month = 8 + i
    const period = `${2005 + Math.floor(month / 12)}-${String(month % 12 + 1).padStart(2, '0')}`
    return `${period};2000.00`
  })
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
    name: 'remuneraciones-2015.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto', ...salaries].join('\n')),
  })
  await expect(page.getByRole('heading', { name: 'Remuneraciones cargadas (120)' })).toBeVisible()
  await page.getByRole('button', { name: 'Mostrar remuneraciones (120)' }).click()
  await page.getByRole('button', { name: 'Mostrar las 108 remuneraciones restantes' }).click()
  await expect(page.getByRole('group', { name: 'Remuneración 120', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('checkbox', { name: comparisonOption }).check()
}

test('compara el cese de 2015 con los mismos datos y permite exportarlo', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await prepareHistoricalComparison(page)
  const requests = (criterion: string) => page.waitForRequest((request) =>
    request.url() === backend + '/v1/haber-inicial' && request.method() === 'POST'
      && request.postDataJSON().criterio_actualizacion === criterion,
  )
  const official = requests('oficial')
  const judicial = requests('judicial_isbic')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const officialRequest = await official
  const payload = officialRequest.postDataJSON()
  expect(payload.remuneraciones).toHaveLength(120)
  expect((await judicial).postDataJSON()).toEqual({ ...payload, criterio_actualizacion: 'judicial_isbic' })
  // T-42 (#161): el corte PC/PAP es el 01/07/1994. Los servicios siguen partidos al 14/07/1994, así que
  // la primera quincena de julio va a la PAP: 14 + 21 años, sin el recorte a 35 de antes. El haber no cambia.
  const officialResponse = await officialRequest.response()
  expect(officialResponse).not.toBeNull()
  const officialResult = await officialResponse?.json()
  expect(officialResult.anios_computados).toEqual({ pc: 14, pap: 21, total: 35 })
  expect(officialResult.advertencias.join(' ')).not.toContain('más de 35 años')
  // La comparación es una sección con vistas: los importes y la trazabilidad del otro criterio (#411).
  const toggle = page.getByRole('button', { name: /Comparación de criterios · Oficial ANSES vs Judicial ISBIC/ })
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
  await page.getByRole('tab', { name: /Importes/ }).click()
  const comparison = page.getByRole('table', { name: 'Importes para la misma historia laboral' })
  const total = comparison.getByRole('row', { name: /^Haber inicial bruto/ })
  await expect(total.getByRole('cell')).toHaveText(['$ 7.106,29', '$ 7.854,64'])
  await page.getByRole('tab', { name: 'Trazabilidad ISBIC' }).click()
  const judicialTrace = page.getByRole('list', { name: 'Trazabilidad · Criterio judicial ISBIC' })
  await expect(judicialTrace).toContainText('Ley 26.417 art. 2')
  await expect(judicialTrace).toContainText('14 años antes del 01/07/1994 (PC, hasta 35) + 21 años desde esa fecha (PAP, sin tope)')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Entregar', exact: true }).click()
  // El detalle de las 120 remuneraciones tiene su propio «Descargar Excel».
  await page.getByRole('group', { name: 'Exportar informe' }).getByRole('button', { name: 'Descargar Excel' }).click()
  const workbook = await download
  expect(workbook.suggestedFilename()).toBe('iusia-haber-inicial-2015-09.xlsx')
  await workbook.saveAs(testInfo.outputPath(workbook.suggestedFilename()))
  await page.pdf({ path: testInfo.outputPath('iusia-haber-inicial-2015-09.pdf'), preferCSSPageSize: true })
})

for (const scenario of [
  { unavailable: 'judicial_isbic', label: 'Criterio judicial ISBIC', availableTotal: '$ 7.106,29' },
  { unavailable: 'oficial', label: 'Coeficientes oficiales', availableTotal: '$ 7.854,64' },
]) {
  test(`conserva el haber disponible cuando falla ${scenario.unavailable}`, async ({ page }) => {
    await page.route(backend + '/v1/haber-inicial', async (route) => {
      if (route.request().method() === 'POST' && route.request().postDataJSON().criterio_actualizacion === scenario.unavailable) {
        await route.fulfill({
          status: 404,
          json: { codigo: 'SIN_DATOS', mensaje: 'Serie de prueba no disponible.' },
          headers: { 'access-control-allow-origin': 'http://localhost:5173' },
        })
      } else {
        await route.continue()
      }
    })
    await prepareHistoricalComparison(page)
    await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(
      `Comparación incompleta · ${scenario.label}. Serie de prueba no disponible.`,
    )
    await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText(scenario.availableTotal)
    await expect(page.getByRole('heading', { name: 'Comparación de criterios' })).toHaveCount(0)
  })
}
