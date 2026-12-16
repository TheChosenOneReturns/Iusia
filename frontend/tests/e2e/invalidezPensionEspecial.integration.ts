import { expect, test } from './fixtures'
import {
  calculateMagistratePension, calculateRetirement, calculateTeacherPension, expectMagistratePension, expectMagistrateRetirement,
  expectTeacherPension, expectTeacherRetirement, regimeRegion, retirementExamples,
} from './invalidezPensionEspecial'
import teacherRetirement from '../../../contracts/ejemplos/retiro-invalidez-docente.resultado.json' with { type: 'json' }
import magistrateRetirement from '../../../contracts/ejemplos/retiro-invalidez-magistrado.resultado.json' with { type: 'json' }
import teacherPension from '../../../contracts/ejemplos/pension-docente.resultado.json' with { type: 'json' }
import magistratePension from '../../../contracts/ejemplos/pension-magistrado.resultado.json' with { type: 'json' }

// T-138 (#387) contra FastAPI: el backend devuelve exactos los ejemplos de T-136.
test('el retiro de un docente en funciones da el ejemplo del contrato', async ({ page }) => {
  const answer = await calculateRetirement(page, retirementExamples.teacher)
  expect(await answer.json()).toEqual(teacherRetirement.value)
  await expectTeacherRetirement(page)
})

test('el retiro de un magistrado con menos de 120 meses da el ejemplo del contrato', async ({ page }) => {
  const answer = await calculateRetirement(page, retirementExamples.magistrate)
  expect(await answer.json()).toEqual(magistrateRetirement.value)
  await expectMagistrateRetirement(page)
})

test('fuera de funciones el retiro es el general y el aviso lo dice', async ({ page }) => {
  const answer = await calculateRetirement(page, { ...retirementExamples.teacher, regimen_especial: { en_funciones: false } })
  // El 50 % del ingreso base, como aportante irregular con derecho.
  expect(await answer.json()).toMatchObject({ haber_inicial: '800000.00' })
  await expect(page.getByText(/La persona no estaba en funciones/)).toBeVisible()
  await expect(regimeRegion(page, 'Docente')).toHaveCount(0)
})

test('la pensión de una docente en actividad da el ejemplo del contrato', async ({ page }) => {
  const answer = await calculateTeacherPension(page)
  expect(await answer.json()).toEqual(teacherPension.value)
  await expectTeacherPension(page)
})

test('la pensión de una jueza jubilada da el ejemplo del contrato', async ({ page }) => {
  const answer = await calculateMagistratePension(page)
  expect(await answer.json()).toEqual(magistratePension.value)
  await expectMagistratePension(page)
})
