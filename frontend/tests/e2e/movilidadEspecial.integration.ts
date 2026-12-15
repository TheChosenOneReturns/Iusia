import type { Response } from '@playwright/test'
import comparativo from '../../../contracts/ejemplos/comparativo-docente.resultado.json' with { type: 'json' }
import liquidacion from '../../../contracts/ejemplos/liquidacion-docente.resultado.json' with { type: 'json' }
import docente from '../../../contracts/ejemplos/movilidad-docente.resultado.json' with { type: 'json' }
import magistrado from '../../../contracts/ejemplos/movilidad-magistrado.resultado.json' with { type: 'json' }
import { expect, test } from './fixtures'
import {
  abrirDocente, compararDocente, liquidarDocente, liquidarEscenarioDelRegimen, moverRegimen, pegarCargo, tablaDelRegimen,
} from './movilidadEspecial'

// T-126 contra FastAPI: los cuatro ejemplos dorados de T-124 salen exactos desde las pantallas. `version_datos` es del
// servidor, que puede tener datos más nuevos que el ejemplo.
const sinVersion = (resultado: Record<string, unknown>) => ({ ...resultado, version_datos: undefined })

/** El haber general que otorgó la API: el que la movilidad del régimen necesita como punto de partida. */
async function haberGeneral(respuesta: Response) {
  const { regimen_especial: especial } = await respuesta.json() as { regimen_especial: { haber_general: string; haber_general_otorgado?: string } }
  return especial.haber_general_otorgado ?? especial.haber_general
}

for (const [cual, dorado] of [['docente', docente], ['magistrado', magistrado]] as const) {
  test(`la movilidad del ${cual} da el ejemplo del contrato`, async ({ page }) => {
    const respuesta = await moverRegimen(page, cual)
    expect(respuesta.status()).toBe(200)
    expect(sinVersion(await respuesta.json())).toEqual(sinVersion(dorado.value))
  })
}

test('la liquidación docente da el ejemplo del contrato', async ({ page }) => {
  const respuesta = await liquidarDocente(page)
  expect(respuesta.status()).toBe(200)
  expect(sinVersion(await respuesta.json())).toEqual(sinVersion(liquidacion.value))
  await expect(page.getByRole('region', { name: 'Resultado de liquidación' })).toContainText('$ 532.740,36')
})

test('el comparativo docente da el ejemplo, y Liquidación reproduce su total', async ({ page }) => {
  const general = await haberGeneral(await abrirDocente(page))
  const respuesta = await compararDocente(page)
  expect(respuesta.status()).toBe(200)
  expect(sinVersion(await respuesta.json())).toEqual(sinVersion(comparativo.value))
  await liquidarEscenarioDelRegimen(page)
  await expect(page.getByLabel(/^Haber general en el alta/)).toHaveValue(general)
  await page.getByRole('button', { name: 'Continuar' }).click()
  // Lo cobrado con la movilidad general es lo que estimó el comparativo: el total tiene que ser el mismo.
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  await expect(page.getByRole('region', { name: 'Resultado de liquidación' })).toContainText('$ 532.740,36')
})

test('del haber inicial a Movilidad llega el régimen con su haber general', async ({ page }) => {
  const general = await haberGeneral(await abrirDocente(page))
  await page.getByRole('link', { name: 'Proyectar con movilidad' }).click()
  await expect(page.getByLabel(/^Régimen del haber/)).toHaveValue('docente')
  await expect(page.getByLabel(/^Haber general en el período base/)).toHaveValue(general)
  await page.getByRole('button', { name: 'Empezar con esa' }).click()
  await pegarCargo(page, [{ periodo: '2025-07', monto: '1470000.00' }])
  await page.getByLabel(/^Período final/).fill('2025-09')
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await expect(tablaDelRegimen(page).getByRole('row', { name: /09\/2025/ })).toContainText('$ 1.205.400,00')
  await page.getByRole('main').getByRole('link', { name: /Liquidar la sentencia/ }).click()
  await expect(page.getByLabel(/^Régimen del haber/)).toHaveValue('docente')
})
