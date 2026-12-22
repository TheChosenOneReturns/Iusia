import { abrirEjemplo } from '../e2e/abrirEjemplo'
import { expect, ingresar, pedir, test } from './pasos'
import { API } from './servidor'

/**
 * E4-01 contra FastAPI, con una cuenta creada en la corrida. Es la aceptación del Plan maestro: casos que ya
 * existían sin cliente, homónimos, un CUIL repetido, vincular y desvincular sin perder resultados ni constancias.
 */
interface CasoApi { id: string; version: number; nombre: string; cliente: { id: string } | null; borrador: unknown; resultados: Record<string, { resultado: unknown }> }
const NOMBRE = 'Pérez Ficticio, Juan'

test('dos casos viejos pasan a un mismo cliente sin perder nada, y el homónimo queda aparte', async ({ page }) => {
  await ingresar(page)
  // Un caso con su resultado sellado, guardado desde la pantalla, y otro que quedó en borrador.
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await page.getByRole('button', { name: /^Guardar( caso)?$/ }).first().click()
  const guardar = page.getByRole('dialog', { name: 'Guardar el caso' })
  await guardar.getByLabel('Nombre del caso').fill(NOMBRE)
  await guardar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText(`Caso guardado: ${NOMBRE}`).first()).toBeVisible()
  await pedir(page, '/v1/casos', { method: 'POST', cuerpo: { nombre: `${NOMBRE} (reajuste)`, tramite: 'jubilacion_ordinaria', borrador: { fields: { 'carga.paso': 1 }, stages: {} } } })
  const lista = async () => (await pedir<{ casos: CasoApi[] }>(page, '/v1/casos')).casos
  const calculado = (await lista()).find(({ nombre }) => nombre === NOMBRE)!
  const completo = () => pedir<CasoApi>(page, `/v1/casos/${calculado.id}`)
  const constancias = async () => (await pedir<{ constancias: { id: string }[] }>(page, `/v1/casos/${calculado.id}/constancias`)).constancias.map(({ id }) => id)
  const antes = await completo()
  const selladas = await constancias()
  expect(calculado.cliente).toBeNull()
  expect(selladas.length).toBeGreaterThan(0)

  // El caso calculado crea su cliente desde la portada, con el nombre que ya tenía.
  await page.goto(`/casos/${calculado.id}`)
  await page.getByRole('button', { name: 'Asignar cliente' }).click()
  const asignar = page.getByRole('dialog', { name: 'Cliente y responsable' })
  await asignar.getByRole('radio', { name: `Crear cliente: ${NOMBRE}` }).check()
  await asignar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.getByRole('link', { name: NOMBRE }).click()
  await expect(page.getByRole('heading', { level: 1, name: NOMBRE })).toBeVisible()
  await page.getByRole('button', { name: 'Editar' }).click()
  const editar = page.getByRole('dialog', { name: 'Editar cliente' })
  await editar.getByLabel(/^CUIL/).fill('20-00000000-1')
  await editar.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('20-00000000-1')).toBeVisible()

  // El segundo caso se suma desde la ficha.
  await page.getByRole('button', { name: 'Vincular un caso' }).click()
  const vincular = page.getByRole('dialog', { name: 'Vincular casos' })
  await vincular.getByRole('checkbox', { name: /reajuste/ }).check()
  await vincular.getByRole('button', { name: 'Vincular', exact: true }).click()
  const suyos = page.getByRole('table', { name: `Casos de ${NOMBRE}` })
  await expect(suyos.locator('tbody tr')).toHaveCount(2)

  // Un homónimo se puede crear; con el mismo CUIL, no. El servidor también lo rechaza.
  await page.getByRole('link', { name: 'Volver a los clientes' }).click()
  await page.getByRole('button', { name: 'Nuevo cliente' }).click()
  const alta = page.getByRole('dialog', { name: 'Nuevo cliente' })
  await alta.getByLabel('Nombre').fill('Perez Ficticio, Juan')
  await expect(alta.getByRole('status')).toContainText('Ya hay un cliente con este nombre')
  await alta.getByLabel(/^CUIL/).fill('20000000001')
  await alta.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(alta).toContainText(`Ese CUIL ya es de ${NOMBRE}.`)
  await expect(pedir(page, '/v1/clientes', { method: 'POST', cuerpo: { nombre: 'Otro', cuil: '20000000001' } })).rejects.toThrow(/CONFLICTO/)
  await alta.getByLabel(/^CUIL/).fill('')
  await alta.getByRole('button', { name: 'Crear cliente' }).click()
  await expect(page.getByText(/Todavía no tiene casos/)).toBeVisible()
  expect((await pedir<{ clientes: { casos: number }[] }>(page, '/v1/clientes')).clientes.map(({ casos }) => casos).sort()).toEqual([0, 2])

  // Quitar el caso calculado y borrar el cliente no cambian el cálculo ni las constancias.
  await page.goto('/clientes')
  await page.getByRole('link', { name: NOMBRE, exact: true }).click()
  await suyos.getByRole('button', { name: `Más acciones de ${NOMBRE}`, exact: true }).click()
  await suyos.getByRole('button', { name: 'Quitar de este cliente' }).click()
  await expect(suyos.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(suyos.locator('tbody tr')).toHaveCount(2)
  await page.getByRole('button', { name: 'Más acciones del cliente' }).click()
  await page.getByRole('button', { name: 'Borrar cliente' }).click()
  await page.getByRole('dialog', { name: `¿Borrar a ${NOMBRE}?` }).getByRole('button', { name: 'Borrar cliente' }).click()
  await page.waitForURL('**/clientes')
  const despues = await completo()
  expect(despues.cliente).toBeNull()
  expect(despues.resultados).toEqual(antes.resultados)
  expect(despues.borrador).toEqual(antes.borrador)
  expect(await constancias()).toEqual(selladas)
  expect(await lista()).toHaveLength(2)
})

test('un caso nuevo de un cliente se guarda a su nombre, y vincular el caso abierto no choca con el guardado', async ({ page }) => {
  const conflictos: string[] = []
  page.on('response', (r) => { if (r.url().startsWith(API) && r.status() === 409) conflictos.push(r.url()) })
  await ingresar(page, '/clientes')
  const [uno, dos] = await Promise.all(['García Ficticia, Elena', 'Díaz Ficticio, Raúl'].map((nombre) =>
    pedir<{ id: string }>(page, '/v1/clientes', { method: 'POST', cuerpo: { nombre } })))
  await page.goto(`/clientes/${uno.id}`)
  await page.getByRole('button', { name: 'Nuevo caso' }).click()
  await expect(page.getByText('Cliente: García Ficticia, Elena')).toBeVisible()
  const creado = page.waitForResponse((r) => r.url() === `${API}/v1/casos` && r.request().method() === 'POST')
  await page.getByLabel('Fecha de nacimiento').fill('1960-05-10')
  const caso = await (await creado).json() as CasoApi
  expect(caso.cliente?.id).toBe(uno.id)

  // Con el caso abierto se cambia el cliente y se sigue cargando.
  await page.getByRole('link', { name: caso.nombre }).first().click()
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
  const asignar = page.getByRole('dialog', { name: 'Cliente y responsable' })
  await asignar.getByRole('radio', { name: /Díaz Ficticio, Raúl/ }).check()
  await asignar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(asignar).toBeHidden()
  await page.getByRole('link', { name: 'Carga del caso' }).first().click()
  const guardado = page.waitForResponse((r) => r.url() === `${API}/v1/casos/${caso.id}` && r.request().method() === 'PATCH')
  await page.getByLabel(/Fecha de cese/).fill('2026-10-31')
  expect((await guardado).status()).toBe(200)
  expect(conflictos).toEqual([])
  expect((await pedir<CasoApi>(page, `/v1/casos/${caso.id}`)).cliente?.id).toBe(dos.id)
})
