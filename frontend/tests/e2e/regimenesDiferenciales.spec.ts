import { expect, test } from './fixtures'
import {
  calculateConstruction, calculateHazardous, calculateManual, expectGeneralRules, expectSubsidiaryProration,
} from './regimenesDiferenciales'

// T-55 (#175) contra Prism: cada caso pide su ejemplo del contrato.
test('minas subterráneas, elegida del catálogo, cumple por el régimen general', async ({ page }) => {
  const response = await calculateHazardous(page)
  expect(response.request().headers().prefer).toBe('example=tareas_penosas_regimen_general')
  await expectGeneralRules(page, { activity: true })
})

test('construcción sin los 144 meses se prorratea, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateConstruction(page)
  expect(response.request().headers().prefer).toBe('example=construccion_prorrateo_subsidiario')
  await expectSubsidiaryProration(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('una actividad fuera del catálogo manda solo los requisitos declarados', async ({ page }) => {
  // Prism devuelve el ejemplo de minas subterráneas: acá importa la solicitud.
  const response = await calculateManual(page)
  expect(response.request().headers().prefer).toBe('example=tareas_penosas_regimen_general')
  expect(response.request().postDataJSON()).not.toHaveProperty('actividad_diferencial')
})
