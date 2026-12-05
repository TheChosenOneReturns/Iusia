import { expect, test } from './fixtures'
import {
  calculateConstruction, calculateHazardous, calculateManual, expectGeneralRules, expectSubsidiaryProration,
} from './regimenesDiferenciales'
import constructionResult from '../../../contracts/ejemplos/haber-inicial-construccion.resultado.json' with { type: 'json' }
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

test('los mismos requisitos declarados a mano dan el mismo haber, sin la actividad', async ({ page }) => {
  const response = await calculateManual(page)
  const body = await response.json()
  expect(body.regimen_diferencial).not.toHaveProperty('actividad')
  expect(body.regimen_diferencial).toMatchObject({ metodo: 'prorrateo', requisitos_aplicados: 'regimen_general', edad_regimen: 50, anios_regimen: 25 })
  await expectGeneralRules(page, { activity: false })
})
