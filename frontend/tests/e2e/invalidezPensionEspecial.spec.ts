import { expect, test } from './fixtures'
import {
  calculateMagistratePension, calculateRetirement, calculateTeacherPension, expectMagistratePension, expectMagistrateRetirement,
  expectTeacherPension, expectTeacherRetirement, retirementExamples,
} from './invalidezPensionEspecial'

// T-138 (#387) contra Prism: cada caso pide su ejemplo del contrato.
test('el retiro de un docente en funciones llega al 82 % y proyecta con su régimen, también en un teléfono', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const answer = await calculateRetirement(page, retirementExamples.teacher)
  expect(answer.request().headers().prefer).toBe('example=regimen_docente')
  await expectTeacherRetirement(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('link', { name: 'Proyectar con movilidad' }).click()
  await expect(page.getByText(/Cargamos el haber del retiro/)).toContainText('del régimen docente')
})

test('el retiro de un magistrado se carga con sus cargos y el último día en que cobró', async ({ page }) => {
  const answer = await calculateRetirement(page, retirementExamples.magistrate)
  expect(answer.request().headers().prefer).toBe('example=regimen_magistrado')
  await expectMagistrateRetirement(page)
})

test('la pensión de una docente en actividad se reparte con el suplemento del régimen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const answer = await calculateTeacherPension(page)
  expect(answer.request().headers().prefer).toBe('example=regimen_docente')
  await expectTeacherPension(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('la pensión de una jueza jubilada sale del haber que cobraba', async ({ page }) => {
  const answer = await calculateMagistratePension(page)
  expect(answer.request().headers().prefer).toBe('example=regimen_magistrado')
  await expectMagistratePension(page)
})
