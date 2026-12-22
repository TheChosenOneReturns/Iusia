import { abrirEjemplo } from '../e2e/abrirEjemplo'
import { CUENTA, expect, ingresar, pedir, reingresar, test } from './pasos'
import { API, WEB } from './servidor'

/** T-227 contra FastAPI: los cálculos son para quien tiene cuenta, y una sesión vencida no hace perder ninguno. */
test('sin cuenta el servidor no calcula, y si la sesión venció el cálculo termina después de reingresar', async ({ page, playwright }) => {
  // Desde afuera, sin la pantalla: la solicitud del ejemplo no pasa, y los datos públicos sí.
  const afuera = await playwright.request.newContext()
  const respuesta = await afuera.post(`${API}/v1/intereses`, { data: {} })
  expect([respuesta.status(), (await respuesta.json() as { codigo: string }).codigo]).toEqual([401, 'SIN_SESION'])
  expect((await afuera.get(`${API}/v1/montos/2026-11`)).status()).toBe(200)
  await afuera.dispose()

  await ingresar(page)
  const vencida = page.getByRole('dialog', { name: 'Tu sesión venció' })

  // Movilidad: con una sentencia salen dos cálculos a la vez, y se ingresa una sola vez.
  await page.goto(`${WEB}/movilidad`)
  await page.getByLabel(/^Haber de partida/).fill('100000,00')
  await page.getByLabel(/^Período base/).fill('2020-12')
  await page.getByLabel(/^Período final/).fill('2021-12')
  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const tramo = page.getByRole('group', { name: 'Tramo 1' })
  await tramo.getByLabel(/^Desde/).fill('2021-01')
  await tramo.getByLabel(/^Hasta/).fill('2021-12')
  await tramo.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')
  await page.context().clearCookies()
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()

  // Si cancela, lo cargado queda como estaba y la pantalla lo dice.
  await vencida.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText(/Tu sesión venció|Ingresá a tu cuenta/).first()).toBeVisible()
  await expect(page.getByLabel(/^Haber de partida/)).toHaveValue('100000,00')

  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await reingresar(page)
  await expect(page.getByRole('table').first()).toBeVisible()

  // El haber inicial, desde una solicitud guardada en Inicio.
  await page.goto(`${WEB}/inicio`)
  await expect(page.getByRole('button', { name: /Abrir solicitud/ })).toBeVisible()
  await page.context().clearCookies()
  const abierta = abrirEjemplo(page)
  await reingresar(page)
  await abierta
  await expect(page.getByText('$ 1.253.182,22').first()).toBeVisible()
  expect((await pedir<{ usuario: { correo: string } }>(page, '/v1/sesion')).usuario.correo).toBe(CUENTA.correo)
})
