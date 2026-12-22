import type { Page } from '@playwright/test'
import { CUENTA, expect, ingresar, pedir, persona, sumar, test } from './pasos'
import { WEB } from './servidor'

/**
 * E4-04 contra FastAPI, con tres cuentas del mismo estudio. Es la aceptación del Plan maestro: lo vencido, lo próximo
 * y lo que no tiene responsable; reasignar y completar se ven en el expediente; cada fecha con su autor y su origen.
 */
interface CasoApi { id: string; version: number; modificado: string }
interface TareasApi { hoy: string; tareas: { id: string; titulo: string; responsable: { nombre: string } | null; situacion: string }[] }
/** La base es la de toda la corrida: este nombre separa su caso de los de las otras pruebas. */
const NOMBRE = 'Agenda Ficticia, Ana'
const BRUNO = persona('Bruno Ficticio', 'bruno@ejemplo.test')
const ELENA = persona('Elena Ficticia', 'elena@ejemplo.test')
const correr = (dia: string, dias: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10)

async function nueva(page: Page, datos: { caso?: string; titulo: string; responsable: string; fecha: string; origen: string; detalle?: string }) {
  await page.getByRole('button', { name: 'Nueva tarea' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nueva tarea' })
  if (datos.caso) await dialogo.getByLabel('Caso', { exact: true }).selectOption({ label: datos.caso })
  await dialogo.getByLabel('Qué hay que hacer').fill(datos.titulo)
  await dialogo.getByLabel(/^Vence el/).fill(datos.fecha)
  await dialogo.getByLabel('De dónde sale la fecha').selectOption({ label: datos.origen })
  if (datos.detalle) await dialogo.getByLabel(/^Detalle de la fecha/).fill(datos.detalle)
  await dialogo.getByLabel('Responsable').selectOption({ label: datos.responsable })
  await dialogo.getByRole('button', { name: 'Crear tarea' }).click()
  await expect(dialogo).toHaveCount(0)
}

test('una tarea se asigna, se completa, queda suelta al reservar el caso y sigue después de reingresar', async ({ page: laura, browser, servidor }) => {
  test.setTimeout(120_000)
  await ingresar(laura)
  const bruno = await sumar(laura, browser, servidor, BRUNO)
  const elena = await sumar(laura, browser, servidor, ELENA)
  const { id } = await pedir<CasoApi>(laura, '/v1/casos', { method: 'POST', cuerpo: { nombre: NOMBRE, tramite: 'pension' } })
  const ver = () => pedir<CasoApi>(laura, `/v1/casos/${id}`)
  const antes = await ver()
  const { hoy } = await pedir<TareasApi>(laura, '/v1/tareas')

  // Laura le deja a Bruno algo que venció ayer. Bruno del caso solo tiene lectura.
  await laura.goto(`${WEB}/casos/${id}`)
  const delCaso = laura.getByRole('region', { name: 'Tareas y vencimientos' })
  await expect(delCaso.getByText(/Todavía no tiene tareas/)).toBeVisible()
  await nueva(laura, { titulo: 'Contestar la vista', responsable: BRUNO.nombre, fecha: correr(hoy, -1), origen: 'Una notificación o cédula', detalle: 'Cédula ficticia 12' })
  await expect(delCaso.getByText('Venció ayer')).toBeVisible()

  await bruno.goto(`${WEB}/inicio`)
  await bruno.getByRole('link', { name: '1 tarea vencida' }).click()
  const vencidas = bruno.getByRole('region', { name: /^Vencidas/ })
  await expect(vencidas.getByText(/Fecha puesta por Cuenta de Prueba .*Origen: una notificación o cédula \(Cédula ficticia 12\)/)).toBeVisible()
  await expect(bruno.getByRole('button', { name: /Más acciones/ })).toHaveCount(0)
  await vencidas.getByRole('checkbox', { name: /Contestar la vista/ }).check()
  await expect(vencidas.getByText(/La hizo Bruno Ficticio/)).toBeVisible()

  // Queda en el expediente, con quién y cuándo, y el caso no cambió de versión.
  await laura.reload()
  await delCaso.getByText('Hechas (1)').click()
  await expect(delCaso.getByText(/La hizo Bruno Ficticio/)).toBeVisible()
  expect(await ver()).toEqual(antes)

  // Desde la agenda, una para mañana a nombre de Elena. Al reservar el caso, Elena deja de verlo y la tarea queda suelta.
  await laura.goto(`${WEB}/agenda`)
  await nueva(laura, { caso: NOMBRE, titulo: 'Llevar la documentación', responsable: ELENA.nombre, fecha: correr(hoy, 1), origen: 'Un turno o una audiencia' })
  await expect(laura.getByRole('region', { name: /^En los próximos 7 días/ }).getByText('Vence mañana')).toBeVisible()
  await elena.goto(`${WEB}/agenda`)
  await expect(elena.getByRole('checkbox', { name: /Llevar la documentación/ })).toBeVisible()
  await laura.goto(`${WEB}/casos/${id}`)
  await laura.getByRole('button', { name: 'Reservar' }).click()
  const reservar = laura.getByRole('dialog', { name: '¿Reservar este caso?' })
  await expect(reservar).toContainText('tareas pendientes, quedan sin responsable')
  await reservar.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(delCaso.getByText('Sin responsable')).toBeVisible()
  await elena.reload()
  await expect(elena.getByText('No hay tareas pendientes')).toBeVisible()
  await laura.goto(`${WEB}/agenda`)
  await laura.getByRole('button', { name: 'Ver 1 tarea sin responsable' }).click()
  await expect(laura.getByRole('checkbox')).toHaveCount(1)

  // Con la sesión cerrada en otra pestaña, completar pide ingresar y después lo guarda.
  await laura.context().clearCookies()
  await laura.getByRole('checkbox', { name: /Llevar la documentación/ }).click()
  const vencida = laura.getByRole('dialog', { name: 'Tu sesión venció' })
  await vencida.getByLabel('Contraseña').fill(CUENTA.contrasena)
  await vencida.getByRole('button', { name: 'Volver a ingresar' }).click()
  await expect(laura.getByRole('checkbox', { name: /Llevar la documentación/ })).toBeChecked()
  await expect(laura.getByText(/La hizo Cuenta de Prueba/)).toBeVisible()
  expect((await pedir<TareasApi>(laura, `/v1/casos/${id}/tareas`)).tareas.map(({ titulo, situacion }) => `${titulo}: ${situacion}`)).toEqual(['Llevar la documentación: hecha', 'Contestar la vista: hecha'])

  // Los demás recorridos usan el mismo estudio: queda como estaba.
  await pedir(laura, `/v1/casos/${id}/archivo`, { method: 'POST' })
  await pedir(laura, `/v1/casos/${id}`, { method: 'DELETE' })
  const { integrantes } = await pedir<{ integrantes: { id: string; correo: string }[] }>(laura, '/v1/estudio/integrantes')
  for (const { id: persona, correo } of integrantes) if ([BRUNO.correo, ELENA.correo].includes(correo)) await pedir(laura, `/v1/estudio/integrantes/${persona}`, { method: 'DELETE' })
  for (const page of [bruno, elena]) await page.context().close()
})
