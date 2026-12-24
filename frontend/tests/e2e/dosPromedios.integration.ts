import { expect, test } from './fixtures'
import mensual from '../../../contracts/ejemplos/haber-inicial-simultaneos.solicitud.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/haber-inicial-dos-promedios.resultado.json' with { type: 'json' }
import { calcularConDosPromedios, input, subirServicios, verResultado } from './dosPromedios'
import { archivoDePlanilla } from './planilla'

// T-218 contra FastAPI: con los dos promedios, el mismo haber que con los meses cargados.

test('los dos promedios dan el dorado y, con los meses, el mismo importe', async ({ page }) => {
  const respuesta = await calcularConDosPromedios(page)
  expect(await respuesta.json()).toEqual(resultado.value)
  await verResultado(page)

  // El mismo caso, ahora con las remuneraciones y las rentas de cada mes.
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Carga del caso' }).click()
  await page.getByRole('main').getByRole('button', { name: /Remuneraciones/ }).first().click()
  await page.getByLabel('Remuneraciones mensuales').check()
  await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
    name: 'remuneraciones.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['periodo;monto;tipo', ...mensual.value.remuneraciones.map(({ periodo, monto, tipo }) => [periodo, monto, tipo].join(';'))].join('\n')),
  })
  await page.getByRole('main').getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('main').getByRole('button', { name: 'Calcular haber inicial' }).click()
  await expect(page.getByRole('region', { name: 'Ficha del caso' })).toContainText('36 remuneraciones de 11/2023 a 10/2026')
  await verResultado(page)
})

test('la consulta de derecho estima con los dos y el cálculo sigue igual', async ({ page }) => {
  await page.goto('/derecho')
  await page.locator('#derecho-fecha').fill(input.fecha_cese)
  await page.locator('#derecho-sexo').selectOption(input.afiliado.sexo)
  await page.locator('#derecho-nacimiento').fill(input.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await subirServicios(page)
  await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
  const cuadro = page.getByRole('region', { name: 'Haber estimado' })
  await cuadro.getByLabel('Promedio en dependencia').fill('3567017')
  await cuadro.getByLabel(/^Promedio de autónomo/).fill('1411159,49')
  await cuadro.getByRole('button', { name: 'Estimar el haber' }).click()
  await expect(cuadro.locator('.derecho-estimacion-importe')).toHaveText('$ 2.171.269,74')

  await page.getByRole('button', { name: /^Calcular primer haber/ }).click()
  await page.waitForURL('**/caso')
  await page.getByRole('main').getByRole('button', { name: /^(Continuar|Revisar)/ }).click()
  await expect(page.getByText('Simulación · $ 3.567.017,00 en dependencia y $ 1.411.159,49 como autónomo')).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: 'Calcular haber inicial' }).click()
  await verResultado(page)
})
