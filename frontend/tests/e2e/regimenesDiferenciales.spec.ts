import { expect, test } from './fixtures'
import {
  calculateAntarctic, calculateConstruction, calculateEquivalence, calculateFlight, calculateHazardous, calculateInsalubrity,
  calculateManual, calculateOil, calculateTrucker, calculateTwoActivities, expectAntarctic, expectEquivalence, expectFlight,
  expectGeneralRules, expectInsalubrity, expectSubsidiaryProration, expectTwoActivities,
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

// T-123 (#346): las actividades por decreto y la declaración de insalubridad.
test('un petrolero se busca y se elige con el teclado', async ({ page }) => {
  const response = await calculateOil(page)
  expect(response.request().headers().prefer).toBe('example=tareas_penosas_petrolero')
})

test('un camionero autónomo, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateTrucker(page)
  expect(response.request().headers().prefer).toBe('example=tareas_penosas_camionero_autonomo')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('un lugar declarado insalubre después avisa los meses anteriores', async ({ page }) => {
  const response = await calculateInsalubrity(page)
  expect(response.request().headers().prefer).toBe('example=insalubre_con_declaracion_posterior')
  await expectInsalubrity(page)
})

test('una actividad fuera del catálogo manda solo los requisitos declarados', async ({ page }) => {
  // Prism devuelve el ejemplo de minas subterráneas: acá importa la solicitud.
  const response = await calculateManual(page)
  expect(response.request().headers().prefer).toBe('example=tareas_penosas_regimen_general')
  expect(response.request().postDataJSON()).not.toHaveProperty('actividad_diferencial')
})

// T-129: los años diferenciales equivalentes en la PC y la PAP.
test('30 años en boca de pozo muestran las dos lecturas, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateEquivalence(page)
  expect(response.request().headers().prefer).toBe('example=equivalencia_diferencial')
  await expectEquivalence(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

// T-141 (#393): horas de vuelo, tiempo doble y más de una actividad.
test('un aeronavegante carga sus horas de vuelo, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateFlight(page)
  expect(response.request().headers().prefer).toBe('example=aeronavegante')
  await expectFlight(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('los años en la Antártida valen doble', async ({ page }) => {
  const response = await calculateAntarctic(page)
  expect(response.request().headers().prefer).toBe('example=antartida')
  await expectAntarctic(page)
})

test('dos actividades en un mismo caso, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const response = await calculateTwoActivities(page)
  expect(response.request().headers().prefer).toBe('example=dos_actividades_diferenciales')
  await expectTwoActivities(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
