import type { Page } from '@playwright/test'
import { expect, ingresar, pedir, persona, sumar, test } from './pasos'
import { WEB } from './servidor'

/**
 * E4-07 contra FastAPI: se pierde la base entera y se vuelve desde una copia, con dos personas que ven cosas distintas.
 * Lo que revisa la copia por dentro se prueba en `backend/tests/test_restaurar.py`; acá, que la gente pueda seguir.
 */
interface CasoApi { id: string; nombre: string }
const RESERVADO = 'Copia Ficticia, Juan'
const ARCHIVADO = 'Copia Ficticia, Archivado'
const POSTERIOR = 'Copia Ficticia, Posterior'
const BRUNO = persona('Bruno Ficticio', 'bruno.copia@ejemplo.test')

const nombres = async (page: Page, consulta = '') =>
  (await pedir<{ casos: CasoApi[] }>(page, `/v1/casos?limite=100${consulta}`)).casos.map(({ nombre }) => nombre).filter((nombre) => nombre.startsWith('Copia Ficticia')).sort()

test('después de perder la base, cada persona vuelve a ingresar y encuentra lo suyo', async ({ page: laura, browser, servidor }) => {
  test.setTimeout(120_000)
  await ingresar(laura)
  const bruno = await sumar(laura, browser, servidor, BRUNO)
  const crear = (nombre: string, reservado = false) => pedir<CasoApi>(laura, '/v1/casos', { method: 'POST', cuerpo: { nombre, tramite: 'pension', reservado } })
  const { id } = await crear(RESERVADO, true)
  await pedir(laura, `/v1/casos/${id}/tareas`, { method: 'POST', cuerpo: { titulo: 'Contestar la vista' } })
  const archivado = await crear(ARCHIVADO)
  await pedir(laura, `/v1/casos/${archivado.id}/archivo`, { method: 'POST' })
  const antes = await pedir(laura, `/v1/casos/${id}`)

  const copia = await servidor.respaldar()
  const ensayo = await servidor.restaurar(copia)
  expect(ensayo).toMatchObject({ cierra: true })
  await crear(POSTERIOR)
  await servidor.perderYRestaurar(copia)

  // Nadie sigue adentro con una sesión de la copia: la pantalla lo pide y vuelve a donde estaba.
  await laura.goto(`${WEB}/casos/${id}`)
  await laura.waitForURL('**/ingresar?volver=**')
  await ingresar(laura, `/casos/${id}`)
  await expect(laura.getByRole('heading', { name: RESERVADO })).toBeVisible()
  await expect(laura.getByRole('checkbox', { name: 'Hecha: Contestar la vista' })).toBeVisible()
  expect(await pedir(laura, `/v1/casos/${id}`)).toEqual(antes)
  // Lo que se guardó después de la copia no vuelve; lo archivado sigue en la papelera y se restaura desde ahí.
  expect(await nombres(laura)).toEqual([RESERVADO])
  await laura.goto(`${WEB}/casos`)
  await laura.getByRole('tab', { name: /Papelera/ }).click()
  await laura.getByRole('button', { name: `Restaurar ${ARCHIVADO}` }).click()
  await expect(laura.getByText(`Caso restaurado: ${ARCHIVADO}`).first()).toBeVisible()

  await ingresar(bruno, '/casos', BRUNO)
  expect(await nombres(bruno)).toEqual([ARCHIVADO])

  // Los demás recorridos usan el mismo estudio: queda como estaba.
  for (const caso of [id, archivado.id]) {
    await pedir(laura, `/v1/casos/${caso}/archivo`, { method: 'POST' })
    await pedir(laura, `/v1/casos/${caso}`, { method: 'DELETE' })
  }
  const { integrantes } = await pedir<{ integrantes: { id: string; correo: string }[] }>(laura, '/v1/estudio/integrantes')
  await pedir(laura, `/v1/estudio/integrantes/${integrantes.find(({ correo }) => correo === BRUNO.correo)!.id}`, { method: 'DELETE' })
  await bruno.context().close()
})
