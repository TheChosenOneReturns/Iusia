import { expect, test } from './fixtures'
import { calculateLaw, expectLaw, lawExamples } from './ley27675'
import plainResult from '../../../contracts/ejemplos/haber-inicial-ley-27675.resultado.json' with { type: 'json' }
import childrenResult from '../../../contracts/ejemplos/haber-inicial-ley-27675-hijos.resultado.json' with { type: 'json' }
import teacherResult from '../../../contracts/ejemplos/haber-inicial-ley-27675-docente.resultado.json' with { type: 'json' }

// T-135 (#381) contra FastAPI: el backend devuelve exactos los ejemplos de T-133.
test('la jubilación de la Ley 27.675 da el ejemplo del contrato', async ({ page }) => {
  const response = await calculateLaw(page, lawExamples.plain)
  expect(await response.json()).toEqual(plainResult.value)
  await expectLaw(page, '599.182,22', '22 años; se exigen 20')
})

test('con años por hijos da el ejemplo del contrato', async ({ page }) => {
  const response = await calculateLaw(page, lawExamples.children)
  expect(await response.json()).toEqual(childrenResult.value)
  await expectLaw(page, '527.182,22', '18 años + 2 por hijos; se exigen 20')
})

test('con un régimen docente da el ejemplo del contrato (T-178)', async ({ page }) => {
  const response = await calculateLaw(page, lawExamples.teacher)
  expect(await response.json()).toEqual(teacherResult.value)
  await expectLaw(page, '1.312.000,00', '12 años al 31/10/2026')
})
