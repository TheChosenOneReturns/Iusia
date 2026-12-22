import { expect, test } from './fixtures'
import resultado from '../../../contracts/ejemplos/haber-inicial-dos-promedios.resultado.json' with { type: 'json' }
import { calcularConDosPromedios, verResultado } from './dosPromedios'

test('la simulación con un promedio de cada clase pide su ejemplo a Prism', async ({ page }) => {
  const respuesta = await calcularConDosPromedios(page)
  expect(respuesta.request().headers().prefer).toBe('example=dos_promedios')
  expect(await respuesta.json()).toEqual(resultado.value)
  await verResultado(page)
})
