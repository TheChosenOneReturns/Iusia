import { expect, test } from './fixtures'
import result from '../../../contracts/ejemplos/encuadre.resultado.json' with { type: 'json' }
import twoRegimes from '../../../contracts/ejemplos/encuadre-dos-regimenes.resultado.json' with { type: 'json' }
import { chooseTeaching, compareRegimes, compareTwoRegimes } from './encuadre'

// T-171 contra FastAPI: el backend devuelve exacto el ejemplo de T-169, y la vía elegida da el haber que dijo la comparación.
test('compara los regímenes de un caso y elige una vía', async ({ page }) => {
  const response = await compareRegimes(page)
  expect(await response.json()).toEqual(result.value)
  await chooseTeaching(page)
})

test('con dos regímenes especiales a la vez da el reclamo del ejemplo (T-189)', async ({ page }) => {
  const response = await compareTwoRegimes(page)
  expect((await response.json()).integracion).toEqual(twoRegimes.value.integracion)
})
