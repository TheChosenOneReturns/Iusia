import type { Browser, Page } from '@playwright/test'
import { abrirEjemplo } from '../e2e/abrirEjemplo'
import { CUENTA, expect, ingresar, pedir, test } from './pasos'
import { API, WEB, type Servidor } from './servidor'

/**
 * E4-02 contra FastAPI, con tres cuentas del mismo estudio y cada una en su navegador. Es la aceptación del Plan
 * maestro: quién ve y quién cambia, un acceso que se quita con el caso abierto y una sesión vencida.
 */
interface CasoApi { id: string; version: number; nombre: string; reservado: boolean; responsable: { nombre: string }; borrador: unknown; resultados: object }
/** La base es la de toda la corrida: este nombre separa sus casos de los de las otras pruebas. */
const NOMBRE = 'Reservado Ficticio, Juan'
const persona = (nombre: string, correo: string) => ({ nombre, correo, contrasena: CUENTA.contrasena })
const TOMAS = persona('Tomás Ficticio', 'tomas@ejemplo.test')
const SOFIA = persona('Sofía Ficticia', 'sofia@ejemplo.test')

/** Suma a alguien al estudio como lo haría esa persona: con el enlace de la invitación. */
async function sumar(titular: Page, browser: Browser, servidor: Servidor, cuenta: typeof TOMAS) {
  await pedir(titular, '/v1/estudio/invitaciones', { method: 'POST', cuerpo: { correo: cuenta.correo } })
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await page.goto(await servidor.enlace('/invitacion'))
  await page.getByLabel('Nombre y apellido').fill(cuenta.nombre)
  await page.getByLabel('Contraseña', { exact: true }).fill(cuenta.contrasena)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: /Crear la cuenta/ }).click()
  await expect(page.getByText(/ya sos parte de/)).toBeVisible()
  await ingresar(page, '/casos', cuenta)
  return page
}

const lista = async (page: Page) => (await pedir<{ casos: CasoApi[] }>(page, '/v1/casos')).casos.filter(({ nombre }) => nombre.startsWith(NOMBRE))
const panel = (page: Page) => page.getByRole('region', { name: 'Quién puede verlo y cambiarlo' })

test('un caso se comparte, se cambia, se quita con el caso abierto y se reserva sin perder nada', async ({ page: laura, browser, servidor }) => {
  test.setTimeout(120_000)
  await ingresar(laura)
  const tomas = await sumar(laura, browser, servidor, TOMAS)
  const sofia = await sumar(laura, browser, servidor, SOFIA)

  // Tomás guarda un caso con su resultado sellado: lo lleva él.
  await tomas.goto(`${WEB}/inicio`)
  await abrirEjemplo(tomas)
  await tomas.getByRole('button', { name: /^Guardar( caso)?$/ }).first().click()
  const nombrar = tomas.getByRole('dialog', { name: 'Guardar el caso' })
  await nombrar.getByLabel('Nombre del caso').fill(NOMBRE)
  await nombrar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(tomas.getByText(`Caso guardado: ${NOMBRE}`).first()).toBeVisible()
  const { id } = (await lista(tomas)).find(({ nombre }) => nombre === NOMBRE)!
  const ver = (page: Page) => pedir<CasoApi>(page, `/v1/casos/${id}`)
  const original = await ver(tomas)

  // Sofía lo ve en solo lectura. Recorrerlo no guarda nada, no pregunta al salir y descarga su constancia.
  const escrituras: string[] = []
  sofia.on('request', (r) => { if (r.url().startsWith(`${API}/v1/casos`) && !['GET', 'OPTIONS'].includes(r.method())) escrituras.push(`${r.method()} ${r.url()}`) })
  await sofia.goto(`${WEB}/casos/${id}`)
  await expect(sofia.getByText(/Lo lleva Tomás Ficticio\. Podés abrirlo/)).toBeVisible()
  const descarga = sofia.waitForEvent('download')
  await sofia.getByRole('button', { name: /PDF/ }).first().click()
  expect((await descarga).suggestedFilename()).toMatch(/\.pdf$/)
  await sofia.getByRole('button', { name: /Ver resultado/ }).click()
  await expect(sofia.getByText('Solo lectura', { exact: false }).first()).toBeVisible()
  for (const destino of ['Movilidad', 'Liquidación', 'Comparar escenarios', 'Carga del caso']) {
    await sofia.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: destino }).first().click()
    await expect(sofia.getByRole('heading', { level: 1 })).toBeVisible()
  }
  await sofia.waitForTimeout(2_000)
  await sofia.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Casos/ }).first().click()
  await sofia.getByRole('button', { name: /Nuevo caso/ }).click()
  await expect(sofia.getByRole('heading', { level: 1, name: 'Carga del caso' })).toBeVisible()
  await expect(sofia.getByRole('dialog')).toHaveCount(0)
  expect(escrituras).toEqual([])
  expect(await ver(tomas)).toEqual(original)

  // Tomás le da permiso para cambiarlo, sin cambiar la versión del caso.
  await tomas.goto(`${WEB}/casos/${id}`)
  await panel(tomas).getByLabel('Acceso de Sofía Ficticia').selectOption('edicion')
  await expect(tomas.getByText('Sofía Ficticia: lo ve y lo cambia')).toBeVisible()
  expect((await ver(tomas)).version).toBe(original.version)
  await sofia.goto(`${WEB}/casos/${id}`)
  await sofia.getByRole('button', { name: 'Ir a la carga' }).click()
  const cese = sofia.getByLabel(/Fecha de cese/)
  const guardado = sofia.waitForResponse((r) => r.url() === `${API}/v1/casos/${id}` && r.request().method() === 'PATCH')
  await cese.fill('2026-10-31')
  expect((await guardado).status()).toBe(200)

  // Se lo quita y lo reserva mientras Sofía sigue cargando: no se guarda, no se pierde y se puede copiar.
  await panel(tomas).getByRole('button', { name: 'Reservar' }).click()
  const reservar = tomas.getByRole('dialog', { name: '¿Reservar este caso?' })
  await expect(reservar).toContainText('Sofía Ficticia')
  await reservar.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(panel(tomas).getByText('Reservado')).toBeVisible()
  await panel(tomas).getByLabel('Acceso de Sofía Ficticia').selectOption('ninguno')
  await expect(tomas.getByText('Sofía Ficticia: no lo ve')).toBeVisible()
  const antes = await ver(tomas)
  await cese.fill('2026-09-30')
  await expect(sofia.getByText(/Este caso ya no está, o dejaste de tener acceso/).first()).toBeVisible()
  await expect(cese).toHaveValue('2026-09-30')
  await sofia.getByRole('button', { name: 'Guardar una copia' }).first().click()
  await sofia.getByRole('dialog', { name: 'Guardar una copia' }).getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(sofia.getByText(/Es reservado: lo ven vos y el titular/).first()).toBeVisible()
  expect(await ver(tomas)).toEqual(antes)

  // Cada quien ve lo suyo: la copia de Sofía no la ve Tomás; el caso reservado no lo ve Sofía; la titular, todo.
  expect((await lista(sofia)).map(({ nombre }) => nombre)).toEqual([`${NOMBRE} (copia)`])
  expect((await lista(tomas)).map(({ nombre }) => nombre)).toEqual([NOMBRE])
  expect((await lista(laura)).map(({ nombre, reservado }) => `${nombre}: ${reservado}`).sort()).toEqual([`${NOMBRE} (copia): true`, `${NOMBRE}: true`])
  await sofia.goto(`${WEB}/casos/${id}`)
  await expect(sofia.getByRole('alert')).toContainText('No encontramos ese caso')

  // Con la sesión cerrada en otra pestaña, dar un acceso pide ingresar y después lo guarda.
  await tomas.context().clearCookies()
  await panel(tomas).getByLabel('Acceso de Sofía Ficticia').selectOption('lectura')
  const vencida = tomas.getByRole('dialog', { name: 'Tu sesión venció' })
  await vencida.getByLabel('Contraseña').fill(TOMAS.contrasena)
  await vencida.getByRole('button', { name: 'Volver a ingresar' }).click()
  await expect(tomas.getByText('Sofía Ficticia: lo ve', { exact: true })).toBeVisible()
  expect((await lista(sofia)).map(({ nombre }) => nombre)).toContain(NOMBRE)
  for (const page of [tomas, sofia]) await page.context().close()
})
