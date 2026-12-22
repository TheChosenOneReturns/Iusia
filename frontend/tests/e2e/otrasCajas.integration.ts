import profesional from '../../../contracts/ejemplos/haber-inicial-caja-profesional.solicitud.json' with { type: 'json' }
import parte from '../../../contracts/ejemplos/haber-inicial-caja-profesional.resultado.json' with { type: 'json' }
import provincial from '../../../contracts/ejemplos/haber-inicial-caja-provincial.solicitud.json' with { type: 'json' }
import completo from '../../../contracts/ejemplos/haber-inicial-caja-provincial.resultado.json' with { type: 'json' }
import { calculateWithFunds, funds, verdict } from './otrasCajas'
import { expect, test } from './fixtures'

// T-174 contra FastAPI: desde la pantalla salen exactos los dos ejemplos de T-172.
test('con una caja profesional, ANSES paga su parte', async ({ page }) => {
  expect(await (await calculateWithFunds(page, profesional.value)).json()).toEqual(parte.value)
  await expect(verdict(page)).toContainText('$ 516.988,89')
})

test('con una caja provincial otorga ANSES y cuenta todos los años', async ({ page }) => {
  expect(await (await calculateWithFunds(page, provincial.value)).json()).toEqual(completo.value)
  await expect(verdict(page)).toContainText('$ 827.182,22')
})

test('con más años en la provincia, el importe queda como referencia', async ({ page }) => {
  const [otra, anses] = provincial.value.servicios
  const servicios = [{ ...otra, hasta: '2015-10-31' }, { ...anses, desde: '2015-11-01' }]
  await calculateWithFunds(page, { ...provincial.value, servicios })
  await expect(verdict(page)).toContainText('El beneficio lo otorga otra caja, con su propia ley')
  await expect(funds(page)).toContainText('tiene 21 años con aportes, contra 11 años en ANSES')
})
