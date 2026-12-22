import { expect, test } from './fixtures'
import fixture from '../../../contracts/ejemplos/retiro-invalidez-caja-profesional.solicitud.json' with { type: 'json' }
import expected from '../../../contracts/ejemplos/retiro-invalidez-caja-profesional.resultado.json' with { type: 'json' }
import pension from '../../../contracts/ejemplos/pension-jubilado-en-proporcion.solicitud.json' with { type: 'json' }
import pensionEsperada from '../../../contracts/ejemplos/pension-jubilado-en-proporcion.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

// T-177 contra FastAPI: desde la pantalla salen exactos los dos ejemplos de T-175.
test('el retiro con una caja profesional da la parte de ANSES', async ({ page }) => {
  const input = fixture.value
  await page.goto('/retiro-invalidez')
  await page.getByRole('form', { name: 'Datos del retiro' }).getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de invalidez/).fill(input.fecha_invalidez)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByLabel(/^Incapacidad dictaminada/).fill(input.porcentaje_incapacidad)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^Condición del aportante/).selectOption(input.condicion_aportante)
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
    name: 'retiro.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto;tipo', ...input.remuneraciones.map(({ periodo, monto, tipo }) => [periodo, monto, tipo].join(';'))].join('\n')),
  })
  await page.getByText('Aportes en otra caja (opcional)').click()
  await page.getByRole('button', { name: 'Agregar otra caja' }).click()
  const otra = page.getByRole('group', { name: 'Otra caja 1' })
  await otra.getByLabel('Caja').selectOption(input.otras_cajas[0].caja)
  await otra.getByLabel(/^Nombre/).fill(input.otras_cajas[0].nombre)
  await otra.getByLabel('Meses con aportes').fill(String(input.otras_cajas[0].meses))
  await page.getByLabel(/^Meses con aportes en ANSES/).fill(String(input.meses_anses))
  const pending = page.waitForResponse((r) => r.url().endsWith('/v1/retiro-invalidez') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular retiro' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(expected.value)
  await expect(page.getByRole('region', { name: 'Haber del retiro por invalidez' })).toContainText('Es la parte de ANSES, el 62,50 %')
})

test('la pensión de un jubilado que cobraba en proporción', async ({ page }) => {
  const input = pension.value
  await page.goto('/pension')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de fallecimiento/).fill(input.fecha_fallecimiento)
  await page.getByLabel(/^Haber al fallecimiento/).fill(input.causante.haber)
  await page.getByLabel(/^Parte que pagaba ANSES/).fill(input.causante.porcentaje_anses.replace('.', ','))
  await page.getByLabel('Vínculo').selectOption('conyuge')
  await page.getByLabel(/^Identificador/).fill('Cónyuge')
  const pending = page.waitForResponse((r) => r.url().endsWith('/v1/pension') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(pensionEsperada.value)
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText('$ 420.000,00')
})
