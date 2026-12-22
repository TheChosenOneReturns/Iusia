import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, ingresar, pedir, persona, sumar, test } from './pasos'
import { WEB } from './servidor'

/**
 * E4-05 contra FastAPI, con tres cuentas del mismo estudio. Es la aceptación del Plan maestro: cada cifra abre la lista
 * que la explica, y cada persona cuenta solo los casos que puede ver.
 */
interface CasoApi { id: string; nombre: string; version: number; senales: string[]; estado: string }
interface EntregaApi { alcance: string; formato: string; por: { nombre: string }; vigente: boolean }
/** La base es la de toda la corrida: este nombre separa su caso de los de las otras pruebas. */
const NOMBRE = 'Actividad Ficticia, Juan'
const BRUNO = persona('Bruno Ficticio', 'bruno.actividad@ejemplo.test')
const ELENA = persona('Elena Ficticia', 'elena.actividad@ejemplo.test')
const { value: RESULTADO } = JSON.parse(readFileSync(new URL('../../../contracts/ejemplos/caso-resultado.solicitud.json', import.meta.url), 'utf8')) as { value: Record<string, unknown> }
const VISTAS: [string, (caso: CasoApi) => boolean][] = [
  ['Borradores detenidos', ({ senales }) => senales.includes('borrador_detenido')],
  ['En revisión', ({ senales }) => senales.includes('en_revision')],
  ['Sin entregar', ({ senales }) => senales.includes('sin_entregar')],
  ['Con datos anteriores', ({ estado }) => estado === 'desactualizado'],
  ['Entregados en 30 días', ({ senales }) => senales.includes('entregado')],
]

/** Cada número, contra la lista que abre y contra lo que la API le muestra a esa persona. */
async function revisar(page: Page) {
  await page.goto(`${WEB}/casos`)
  const cifras = page.getByRole('group', { name: 'Ver los casos por situación' })
  const tabla = page.getByRole('table', { name: 'Casos del estudio' })
  const { casos } = await pedir<{ casos: CasoApi[] }>(page, '/v1/casos?limite=100')
  await expect(tabla.getByRole('rowheader')).toHaveCount(casos.length)
  const vistos: Record<string, boolean> = {}
  for (const [titulo, vale] of VISTAS) {
    const suyos = casos.filter(vale)
    const boton = cifras.getByRole('button', { name: `${suyos.length} ${titulo}`, exact: true })
    await expect(boton).toBeVisible()
    vistos[titulo] = suyos.some(({ nombre }) => nombre === NOMBRE)
    if (suyos.length === 0) continue
    await boton.click()
    await expect(tabla.getByRole('rowheader')).toHaveCount(suyos.length)
    for (const { nombre } of suyos) await expect(tabla.getByRole('link', { name: nombre, exact: true }).first()).toBeVisible()
    await boton.click()
  }
  return VISTAS.map(([titulo]) => titulo).filter((titulo) => vistos[titulo])
}

test('los números de cada persona son los casos que ve, y se mueven al entregar, revisar y recalcular', async ({ page: laura, browser, servidor }) => {
  test.setTimeout(120_000)
  await laura.addInitScript(() => { window.print = () => undefined })
  await ingresar(laura)
  const bruno = await sumar(laura, browser, servidor, BRUNO)
  const elena = await sumar(laura, browser, servidor, ELENA)
  const { id } = await pedir<CasoApi>(laura, '/v1/casos', { method: 'POST', cuerpo: { nombre: NOMBRE, tramite: 'jubilacion_ordinaria', reservado: true } })
  const ruta = `/v1/casos/${id}`
  const calcular = () => pedir(laura, `${ruta}/resultados/haber_inicial`, { method: 'PUT', cuerpo: { ...RESULTADO, constancias: [] } })
  await calcular()
  const { integrantes } = await pedir<{ integrantes: { id: string; correo: string }[] }>(laura, '/v1/estudio/integrantes')
  const idDe = (correo: string) => integrantes.find((persona) => persona.correo === correo)!.id
  await pedir(laura, `${ruta}/accesos/${idDe(BRUNO.correo)}`, { method: 'PUT', cuerpo: { nivel: 'lectura' } })

  // Elena tiene uno propio, abierto: lo cuentan los tres.
  const { id: propio } = await pedir<CasoApi>(elena, '/v1/casos', { method: 'POST', cuerpo: { nombre: 'Actividad Ficticia, Elena', tramite: 'pension' } })
  await pedir(elena, `/v1/casos/${propio}/resultados/haber_inicial`, { method: 'PUT', cuerpo: { ...RESULTADO, constancias: [] } })

  // Reservado: Bruno lo cuenta porque tiene acceso; Elena, no.
  expect(await revisar(laura)).toContain('Sin entregar')
  expect(await revisar(bruno)).toContain('Sin entregar')
  expect(await revisar(elena)).toEqual([])

  // Laura le pide a Bruno que lo revise, desde la portada.
  await laura.goto(`${WEB}/casos/${id}`)
  await expect(laura.getByText('El último cálculo no tiene ninguna entrega anotada.')).toBeVisible()
  await laura.getByRole('button', { name: 'Pedir una revisión' }).click()
  const dialogo = laura.getByRole('dialog', { name: 'Pedir una revisión' })
  await expect(dialogo.getByLabel('Quién revisa')).toHaveValue(idDe(BRUNO.correo))
  await dialogo.getByRole('button', { name: 'Pedir revisión' }).click()
  await expect(dialogo).toHaveCount(0)
  expect(await revisar(bruno)).toEqual(expect.arrayContaining(['En revisión', 'Sin entregar']))
  await bruno.goto(`${WEB}/casos?ver=en_revision`)
  await bruno.getByRole('link', { name: NOMBRE, exact: true }).click()
  await bruno.getByRole('checkbox', { name: 'Hecha: Revisar el cálculo' }).check()
  await expect(bruno.getByText(/Lo revisó Bruno Ficticio/)).toBeVisible()

  // Imprimir desde el resultado guardado lo anota; abrir y mirar, no. Bruno, con solo lectura, tampoco.
  await laura.getByRole('button', { name: /Ver resultado/ }).click()
  await laura.waitForURL('**/haber-inicial')
  expect((await pedir<{ entregas: EntregaApi[] }>(laura, `${ruta}/entregas`)).entregas).toEqual([])
  const { version } = await pedir<CasoApi>(laura, ruta)
  const anotada = laura.waitForResponse((r) => r.url().endsWith(`${ruta}/entregas`) && r.request().method() === 'POST')
  await laura.getByRole('button', { name: 'Entregar' }).click()
  await laura.getByRole('button', { name: 'Imprimir / Guardar PDF' }).click()
  expect((await anotada).status()).toBe(201)
  const { entregas } = await pedir<{ entregas: EntregaApi[] }>(laura, `${ruta}/entregas`)
  expect(entregas.map(({ alcance, formato, por, vigente }) => [alcance, formato, por.nombre, vigente])).toEqual([['resultado', 'pdf', 'Cuenta de Prueba', true]])
  expect(version).toBeGreaterThan(0)
  const trasEntregar = await revisar(laura)
  expect(trasEntregar).toContain('Entregados en 30 días')
  expect(trasEntregar).not.toContain('Sin entregar')
  expect(trasEntregar).not.toContain('En revisión')
  await bruno.goto(`${WEB}/casos/${id}`)
  await expect(bruno.getByRole('region', { name: 'Entregas' }).getByText('Del último cálculo')).toBeVisible()

  // Al volver a calcular, lo entregado ya no es lo que dice el caso.
  await laura.waitForTimeout(1100)
  await calcular()
  expect(await revisar(laura)).toEqual(expect.arrayContaining(['Sin entregar', 'Entregados en 30 días']))
  await laura.goto(`${WEB}/casos/${id}`)
  await expect(laura.getByRole('region', { name: 'Entregas' }).getByText('De un cálculo anterior')).toBeVisible()
  expect(await revisar(elena)).toEqual([])

  // Los demás recorridos usan el mismo estudio: queda como estaba.
  for (const caso of [ruta, `/v1/casos/${propio}`]) {
    await pedir(laura, `${caso}/archivo`, { method: 'POST' })
    await pedir(laura, caso, { method: 'DELETE' })
  }
  for (const correo of [BRUNO.correo, ELENA.correo]) await pedir(laura, `/v1/estudio/integrantes/${idDe(correo)}`, { method: 'DELETE' })
  for (const page of [bruno, elena]) await page.context().close()
})
