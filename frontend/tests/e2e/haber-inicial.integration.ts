import { expect, test } from '@playwright/test'
import requestFixture from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import resultFixture from '../../../contracts/ejemplos/haber-inicial.resultado.json' with { type: 'json' }

const backend = 'http://localhost:8000'

test('muestra el caso dorado y su trazabilidad contra FastAPI', async ({ page, request }) => {
  await expect(await request.get(backend + '/v1/salud')).toBeOK()
  const payload = requestFixture.value

  await page.goto('/caso')
  await expect(page.getByText('Modo Integración')).toBeVisible()
  await page.getByLabel(/^Período de alta/).fill(payload.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(payload.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(payload.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(payload.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()

  const rows = payload.servicios.map(({ desde, hasta, tipo, con_aportes }) =>
    [desde, hasta, tipo, con_aportes ? 'sí' : 'no'].join(';'),
  )
  await page.getByLabel('Importar servicios desde CSV').setInputFiles({
    name: 'servicios-dorados.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes', ...rows].join('\n')),
  })
  await expect(page.getByRole('group', { name: `Servicio ${rows.length}`, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(payload.promedio_actualizado)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()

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
  const trace = page.getByRole('region', { name: 'Trazabilidad del cálculo' }).getByRole('listitem')
  await expect(trace).toHaveCount(resultFixture.value.trazabilidad.length)
  for (const [index, step] of resultFixture.value.trazabilidad.entries()) {
    await expect(trace.nth(index)).toContainText(step.formula)
    await expect(trace.nth(index)).toContainText(step.norma)
    if (step.fuente_url) {
      await expect(trace.nth(index).getByRole('link', { name: step.fuente })).toHaveAttribute('href', step.fuente_url)
    }
  }
})
