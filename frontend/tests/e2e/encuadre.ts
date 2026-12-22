import { expect, type Page } from './fixtures'
import request from '../../../contracts/ejemplos/encuadre.solicitud.json' with { type: 'json' }
import twoRegimesRequest from '../../../contracts/ejemplos/encuadre-dos-regimenes.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'
import { pickActivity } from './regimenesDiferenciales'

const { value: example } = request

/** T-171: carga el caso sin elegir el régimen, marcando cada servicio, y compara las vías. Datos ficticios. */
export async function compareRegimes(page: Page) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(example.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(example.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(example.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(example.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()
  // Tres servicios desde una planilla y el cuarto a mano, para probar las dos formas de marcarlos.
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-ficticios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes;regimen_diferencial;moratoria;regimen_especial;frente_a_alumnos',
      ...example.servicios.slice(0, 3).map((s) => [s.desde, s.hasta, s.tipo, 'sí', s.regimen_diferencial ?? '', '', s.regimen_especial ?? '', ''].join(';'))].join('\n')),
  })
  await pickActivity(page, 'socavon', /^Minas subterráneas/)
  await page.getByRole('button', { name: 'Agregar servicio' }).click()
  const last = page.getByRole('group', { name: 'Servicio 4', exact: true })
  await last.getByLabel(/^Servicio desde/).fill(example.servicios[3].desde)
  await last.getByLabel(/^Servicio hasta/).fill(example.servicios[3].hasta)
  await last.getByLabel('Con aportes').check()
  await last.getByLabel('Régimen del servicio').selectOption('docente')
  await last.getByLabel('Frente a alumnos').check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill('1300000')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('link', { name: /^Compará todas las vías/ }).click()

  await page.getByLabel(/^Remuneración del cargo al cese/).fill('1600000')
  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/encuadre') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar regímenes' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(example)
  await expect(page.getByText(/^Se cumplen los requisitos de 2 vías\. La que más paga es la jubilación del régimen docente, con \$ 1\.312\.000,00\.$/)).toBeVisible()
  await expect(page.getByRole('article', { name: 'Régimen docente' })).toContainText('La que más paga')
  await expect(page.getByRole('article', { name: 'Jubilación ordinaria del régimen general' })).toContainText('$ 788.182,22')
  return response
}

/** T-189: investigador y docente universitario a la vez. Las vías no cambian y el reclamo va aparte. Datos ficticios. */
export async function compareTwoRegimes(page: Page) {
  const input = twoRegimesRequest.value
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios-ficticios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes;regimen_especial;frente_a_alumnos',
      ...input.servicios.map((s) => [s.desde, s.hasta, s.tipo, 'sí', s.regimen_especial, s.frente_a_alumnos ? 'sí' : ''].join(';'))].join('\n')),
  })
  await expect(page.getByRole('group', { name: 'Servicio 2', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill('2500000')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('link', { name: /^Compará todas las vías/ }).click()

  const investigador = page.getByRole('group', { name: 'Investigador', exact: true })
  await investigador.getByLabel(/^Remuneración del cargo al cese/).fill('3000000')
  await investigador.getByLabel(/^¿Los 5 años previos/).selectOption('si')
  await page.getByRole('group', { name: 'Docente universitario', exact: true }).getByLabel(/^Remuneración del cargo al cese/).fill('1200000')
  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/encuadre') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Comparar regímenes' }).click()
  const response = await waiting
  const reclamo = page.getByRole('region', { name: /^Reclamo posible/ })
  await expect(reclamo).toContainText('La vía universitaria no está disponible')
  await expect(reclamo).toContainText('Último cese en la universidad')
  await expect(reclamo).toContainText('Haber si prospera el reclamo')
  await expect(reclamo).not.toContainText('se cumplen los dos')
  await expect(reclamo).toContainText('$ 3.452.214,87')
  await expect(reclamo).toContainText('En contra')
  await expect(page.getByRole('article', { name: /investigad/i })).toContainText('La que más paga')
  return response
}

/** De la comparación al cálculo completo de una vía, sin volver a cargar nada. */
export async function chooseTeaching(page: Page) {
  await page.getByRole('article', { name: 'Régimen docente' }).getByRole('button', { name: 'Ver el cálculo completo' }).click()
  await expect(page).toHaveURL(/\/haber-inicial$/)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.312.000,00')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).not.toContainText('No cumple los requisitos')
}
