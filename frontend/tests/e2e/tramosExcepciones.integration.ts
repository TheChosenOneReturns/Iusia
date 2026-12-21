import { expect, test } from './fixtures'

const MOVILIDAD_API = 'http://localhost:8000/v1/movilidad'
const LIQUIDACION_API = 'http://localhost:8000/v1/liquidacion'

test('Movilidad con tramos repetidos de Ley 27.426 y huecos legales automáticos contra FastAPI real', async ({ page }) => {
  await page.goto('/movilidad')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()

  await page.getByLabel(/^Haber de partida/).fill('100000')
  await page.getByLabel(/^Período base/).fill('2020-12')
  await page.getByLabel(/^Período final/).fill('2025-06')

  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const tramo1 = page.getByRole('group', { name: 'Tramo 1', exact: true })
  await tramo1.getByLabel(/^Desde/).fill('2021-01')
  await tramo1.getByLabel(/^Hasta/).fill('2021-12')
  await tramo1.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')

  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const tramo2 = page.getByRole('group', { name: 'Tramo 2', exact: true })
  await tramo2.getByLabel(/^Desde/).fill('2023-01')
  await tramo2.getByLabel(/^Hasta/).fill('2023-12')
  await tramo2.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')

  const timeline = page.getByRole('region', { name: 'Línea temporal de movilidad' })
  await expect(timeline).toContainText('Ley 27.426 (2 tramos)')
  await expect(timeline).toContainText('DNU 274/2024')

  const responsePromise = page.waitForResponse((response) =>
    response.url() === MOVILIDAD_API
    && response.request().method() === 'POST'
    && Boolean(response.request().postDataJSON()?.tramos_sentencia),
  )
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  const response = await responsePromise
  expect(response.status()).toBe(200)
  const data = await response.json()
  expect(data.meses.some((m: { periodo: string; formula: string }) => m.periodo === '2021-03' && m.formula === 'ley_27426')).toBe(true)
  expect(data.meses.some((m: { periodo: string; formula: string }) => m.periodo === '2022-03' && m.formula === 'ley_27609')).toBe(true)
  expect(data.meses.some((m: { periodo: string; formula: string }) => m.periodo === '2023-03' && m.formula === 'ley_27426')).toBe(true)

  await expect(page.getByRole('region', { name: 'Excepciones aplicadas en la movilidad' })).toContainText('Ley 27.426')
})

test('Liquidación con adicional de la sentencia (B21) contra FastAPI real y restauración reversible', async ({ page }) => {
  await page.goto('/liquidacion')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()

  await page.getByLabel(/^Período de alta/).fill('2026-01')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByLabel(/^Haber inicial judicial/).fill('500000')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2026-01')
  await page.getByLabel(/^Importe percibido/).fill('349299.32')
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()

  await page.getByRole('checkbox', { name: /La sentencia suma un porcentaje mensual a la tasa pasiva/ }).check()
  await page.getByLabel(/^Sentencia que lo ordena/).fill('Juzgado Federal 1, autos 999')

  const responsePromise = page.waitForResponse((response) =>
    response.url() === LIQUIDACION_API && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const response = await responsePromise
  expect(response.status()).toBe(200)
  const data = await response.json()
  expect(data.trazabilidad.some((p: { paso: string }) => p.paso === 'Adicional que ordena la sentencia')).toBe(true)

  const result = page.getByRole('region', { name: 'Resultado de liquidación' })
  await expect(result.getByRole('region', { name: 'Excepciones y ajustes aplicados' })).toContainText('Juzgado Federal 1, autos 999')
  await expect(result.getByRole('region', { name: 'Control de conceptos y descuentos' })).toContainText('Adicional de la sentencia (tasa pasiva)')
})

test('verifica contrato real de tramos solapados, fuera de vigencia y repetidos en FastAPI', async ({ request }) => {
  const base = { haber: '100000.00', periodo_base: '2020-12', periodo_hasta: '2025-06' }

  const solapado = await request.post(MOVILIDAD_API, {
    data: {
      ...base,
      tramos_sentencia: [
        { desde: '2021-01', hasta: '2022-06', formula: 'ley_27426' },
        { desde: '2022-01', hasta: '2023-06', formula: 'ley_27426' },
      ],
    },
  })
  expect(solapado.status()).toBe(422)

  const fueraVigencia = await request.post(MOVILIDAD_API, {
    data: {
      ...base,
      tramos_sentencia: [{ desde: '2021-01', hasta: '2021-12', formula: 'ley_26417' }],
    },
  })
  expect(fueraVigencia.status()).toBe(404)
  expect((await fueraVigencia.json()).codigo).toBe('SIN_DATOS')

  const repetido = await request.post(MOVILIDAD_API, {
    data: {
      ...base,
      tramos_sentencia: [
        { desde: '2021-01', hasta: '2021-12', formula: 'ley_27426' },
        { desde: '2023-01', hasta: '2023-12', formula: 'ley_27426' },
      ],
    },
  })
  expect(repetido.status()).toBe(200)
})
