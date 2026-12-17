import { expect, test } from './fixtures'
import {
  calculateAntarctic, calculateConstruction, calculateEquivalence, calculateFlight, calculateHazardous, calculateInsalubrity,
  calculateManual, calculateOil, calculateTrucker, calculateTwoActivities, expectAntarctic, expectEquivalence, expectFlight,
  expectGeneralRules, expectInsalubrity, expectSubsidiaryProration, expectTwoActivities,
} from './regimenesDiferenciales'
import flightResult from '../../../contracts/ejemplos/haber-inicial-aeronavegante.resultado.json' with { type: 'json' }
import antarcticResult from '../../../contracts/ejemplos/haber-inicial-antartida.resultado.json' with { type: 'json' }
import twoActivitiesResult from '../../../contracts/ejemplos/haber-inicial-dos-diferenciales.resultado.json' with { type: 'json' }
import constructionResult from '../../../contracts/ejemplos/haber-inicial-construccion.resultado.json' with { type: 'json' }
import equivalenceResult from '../../../contracts/ejemplos/haber-inicial-equivalencia-diferencial.resultado.json' with { type: 'json' }
import insalubrityResult from '../../../contracts/ejemplos/haber-inicial-insalubre.resultado.json' with { type: 'json' }
import oilResult from '../../../contracts/ejemplos/haber-inicial-petrolero.resultado.json' with { type: 'json' }
import truckerResult from '../../../contracts/ejemplos/haber-inicial-camionero-autonomo.resultado.json' with { type: 'json' }
import hazardousResult from '../../../contracts/ejemplos/haber-inicial-tareas-penosas.resultado.json' with { type: 'json' }

// T-55 (#175) contra FastAPI: el backend devuelve exactos los ejemplos de T-48.
test('minas subterráneas, elegida del catálogo, cumple por el régimen general', async ({ page }) => {
  const response = await calculateHazardous(page)
  expect(await response.json()).toEqual(hazardousResult.value)
  await expectGeneralRules(page, { activity: true })
})

test('construcción sin los 144 meses se prorratea', async ({ page }) => {
  const response = await calculateConstruction(page)
  expect(await response.json()).toEqual(constructionResult.value)
  await expectSubsidiaryProration(page)
})

// T-123 (#346) contra FastAPI: los dorados de T-121.
test('un petrolero da el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateOil(page)).json()).toEqual(oilResult.value)
})

test('un camionero autónomo da el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateTrucker(page)).json()).toEqual(truckerResult.value)
})

test('un lugar declarado insalubre después da el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateInsalubrity(page)).json()).toEqual(insalubrityResult.value)
  await expectInsalubrity(page)
})

test('los mismos requisitos declarados a mano dan el mismo haber, sin la actividad', async ({ page }) => {
  const response = await calculateManual(page)
  const body = await response.json()
  expect(body.regimen_diferencial).not.toHaveProperty('actividad')
  expect(body.regimen_diferencial).toMatchObject({ metodo: 'prorrateo', requisitos_aplicados: 'regimen_general', edad_regimen: 50, anios_regimen: 25 })
  await expectGeneralRules(page, { activity: false })
})

// T-129 contra FastAPI: las dos lecturas de los años equivalentes, con los importes del dorado.
test('30 años en boca de pozo dan el ejemplo del contrato, con las dos lecturas', async ({ page }) => {
  const response = await calculateEquivalence(page)
  expect(await response.json()).toEqual(equivalenceResult.value)
  await expectEquivalence(page)
})

// T-141 (#393) contra FastAPI: los dorados de T-139.
test('un aeronavegante da el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateFlight(page)).json()).toEqual(flightResult.value)
  await expectFlight(page)
})

test('la Antártida da el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateAntarctic(page)).json()).toEqual(antarcticResult.value)
  await expectAntarctic(page)
})

test('dos actividades dan el ejemplo del contrato', async ({ page }) => {
  expect(await (await calculateTwoActivities(page)).json()).toEqual(twoActivitiesResult.value)
  await expectTwoActivities(page)
})
