import { expect, test } from './fixtures'
import fixture from '../../../contracts/ejemplos/retiro-invalidez.solicitud.json' with { type: 'json' }
import expected from '../../../contracts/ejemplos/retiro-invalidez.resultado.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

test('calcula el retiro con las 60 remuneraciones del ejemplo de FastAPI', async ({ page }) => {
  const input = fixture.value
  await page.goto('/caso')
  await page.getByRole('link', { name: 'Calcular retiro por invalidez' }).click()
  await page.getByRole('form', { name: 'Datos del retiro' }).getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de invalidez/).fill(input.fecha_invalidez)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByLabel(/^Incapacidad dictaminada/).fill(input.porcentaje_incapacidad)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^Condición del aportante/).selectOption(input.condicion_aportante)
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
    name: 'retiro.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto;tipo', ...input.remuneraciones.map(({ periodo, monto, tipo }) =>
      [periodo, monto, tipo].join(';'),
    )].join('\n')),
  })
  await expect(page.getByRole('status').filter({ hasText: '60 filas' })).toContainText('60 filas')
  // v5: el alta quedó en el paso anterior; que la importación no la pisó lo dice la solicitud enviada, abajo.
  const pending = page.waitForResponse((response) =>
    response.url().endsWith('/v1/retiro-invalidez') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Calcular retiro' }).click()
  const response = await pending
  expect(response.request().postDataJSON()).toEqual(input)
  expect(await response.json()).toEqual(expected.value)
  const result = page.getByRole('region', { name: 'Haber del retiro por invalidez' })
  await expect(result).toContainText('$ 1.598.774,02')
  await expect(result).toContainText('Meses computados')
  const warnings = result.getByRole('region', { name: 'Advertencias del cálculo' })
  await expect(warnings).toContainText('la API no la verifica con los servicios')
  // T-43 (#162) aplica los topes del alta al retiro: sale el aviso provisional y llega su paso.
  await expect(warnings).not.toContainText('pendiente de revisión')
  const trace = result.getByRole('region', { name: 'Trazabilidad del cálculo' })
  await expect(trace).toContainText('Haber inicial')
  await expect(trace).toContainText('mín($ 2.988.765,82; máx($ 444.158,46; $ 1.598.774,02))')
})
