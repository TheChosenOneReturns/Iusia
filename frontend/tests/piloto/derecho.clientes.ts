import { archivoDePlanilla } from '../e2e/planilla'
import { expect, ingresar, pedir, test } from './pasos'
import { WEB } from './servidor'

/**
 * T-217 contra FastAPI: una primera consulta se guarda desde su pantalla, queda en la portada del caso y se reabre como
 * estaba. Empezar otra no toca el caso anterior.
 */
const NOMBRE = 'Consulta Ficticia, Marta'

test('la consulta de derecho se guarda con el caso, se reabre y no se mezcla con la próxima', async ({ page }) => {
  await ingresar(page)
  await page.goto(`${WEB}/derecho`)
  await page.locator('#derecho-fecha').fill('2026-10-31')
  await page.locator('#derecho-sexo').selectOption('mujer')
  await page.locator('#derecho-nacimiento').fill('1966-05-20')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv', buffer: Buffer.from('desde;hasta;tipo;con_aportes\n1990-03-01;2026-10-31;dependencia;si\n'),
  })
  await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
  await expect(page.locator('#derecho-veredicto-titulo')).toBeVisible()

  // Se guarda sin salir de la consulta.
  await page.getByRole('button', { name: /^Guardar( caso)?$/ }).click()
  const dialogo = page.getByRole('dialog', { name: 'Guardar el caso' })
  await dialogo.getByLabel('Nombre del caso').fill(NOMBRE)
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText(`Caso guardado: ${NOMBRE}`).first()).toBeVisible()

  // En la portada es la primera etapa, y lleva a la evaluación.
  await page.goto(`${WEB}/casos`)
  await page.getByRole('table', { name: 'Casos del estudio' }).getByRole('link', { name: NOMBRE, exact: true }).click()
  await page.waitForURL(/\/casos\/[^/]+$/)
  const id = new URL(page.url()).pathname.split('/').pop()!
  const etapa = page.getByRole('region', { name: 'Etapas del expediente' }).getByRole('listitem').first()
  await expect(etapa).toContainText(/Derecho\s*Hecha/)
  await etapa.getByRole('button', { name: 'Abrir' }).click()
  await page.waitForURL('**/derecho')
  await expect(page.locator('#derecho-veredicto-titulo')).toContainText('Cumple los requisitos evaluados')
  await expect(page.getByText(/La evaluación anterior no corresponde/)).toHaveCount(0)

  // La consulta de otra persona empieza en blanco y el caso guardado queda como estaba.
  const antes = await pedir<{ borrador: unknown }>(page, `/v1/casos/${id}`)
  await page.getByRole('button', { name: 'Caso nuevo' }).click()
  await page.getByRole('dialog', { name: '¿Empezar un caso nuevo?' }).getByRole('button', { name: 'Empezar un caso nuevo' }).click()
  await expect(page.locator('#derecho-nacimiento')).toHaveValue('')
  await expect(page.locator('#derecho-veredicto-titulo')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Etapas del caso' }).getByRole('button', { name: 'Etapa Derecho' })).toBeVisible()
  await page.locator('#derecho-nacimiento').fill('1950-01-01')
  await page.waitForTimeout(2500)
  expect((await pedir<{ borrador: unknown }>(page, `/v1/casos/${id}`)).borrador).toEqual(antes.borrador)

  // En el teléfono, con la pantalla vacía, la barra ofrece retomar y entra entera.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${WEB}/derecho`)
  const retomar = page.getByRole('button', { name: /^Retomar «/ })
  await expect(retomar).toBeVisible()
  await expect(page.getByRole('button', { name: /^Guardar( caso)?$/ })).toBeHidden()
  const [etapas, boton] = await Promise.all([page.getByRole('button', { name: 'Etapa Derecho' }).boundingBox(), retomar.boundingBox()])
  expect(etapas!.x).toBeGreaterThanOrEqual(0)
  expect(boton!.x).toBeGreaterThanOrEqual(etapas!.x + etapas!.width)
  expect(boton!.x + boton!.width).toBeLessThanOrEqual(390)

  // Las demás pruebas usan el mismo estudio: queda sin los casos de esta, tampoco el borrador que se guardó solo.
  const { casos } = await pedir<{ casos: { id: string; nombre: string }[] }>(page, '/v1/casos?limite=100')
  for (const caso of casos.filter((c) => c.id === id || c.nombre.startsWith('Borrador del'))) {
    await pedir(page, `/v1/casos/${caso.id}/archivo`, { method: 'POST' })
    await pedir(page, `/v1/casos/${caso.id}`, { method: 'DELETE' })
  }
})
