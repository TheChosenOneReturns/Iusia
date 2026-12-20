import { expect, test } from './fixtures'
import result from '../../../contracts/ejemplos/encuadre.resultado.json' with { type: 'json' }
import { chooseTeaching, compareRegimes } from './encuadre'

// T-171 contra FastAPI: el backend devuelve exacto el ejemplo de T-169, y la vía elegida da el haber que dijo la comparación.
test('compara los regímenes de un caso y elige una vía', async ({ page }) => {
  const response = await compareRegimes(page)
  expect(await response.json()).toEqual(result.value)
  await chooseTeaching(page)
})
