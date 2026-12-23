import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { abrirEjemplo } from '../e2e/abrirEjemplo'
import { CUENTA, expect, ingresar, pedir, reingresar, test } from './pasos'
import { WEB } from './servidor'

const NOMBRE = 'Copia Ficticia, Ana'

/** Los archivos de un ZIP, por su índice del final. */
function abrirZip(ruta: string) {
  const zip = readFileSync(ruta)
  const fin = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1')
  const archivos: Record<string, string> = {}
  let ficha = zip.readUInt32LE(fin + 16)
  for (let i = zip.readUInt16LE(fin + 10); i > 0; i -= 1) {
    const [comprimido, nombre, extra, nota] = [zip.readUInt32LE(ficha + 20), ...[28, 30, 32].map((lugar) => zip.readUInt16LE(ficha + lugar))]
    const local = zip.readUInt32LE(ficha + 42)
    const desde = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    archivos[zip.toString('utf8', ficha + 46, ficha + 46 + nombre)] = inflateRawSync(zip.subarray(desde, desde + comprimido)).toString('utf8')
    ficha += 46 + nombre + extra + nota
  }
  return archivos
}

/**
 * T-233 contra FastAPI: el titular se lleva todo antes de irse. Que nadie más puede lo prueban `test_exportacion.py` y
 * `cuentas.test.tsx`: acá no se crea otra cuenta, porque la corrida entera tiene un límite de 10 altas por hora.
 */
test('el titular descarga todo lo del estudio, aunque la sesión venza en el medio', async ({ page }) => {
  test.setTimeout(120_000)
  await ingresar(page)
  await page.goto(`${WEB}/inicio`)
  await abrirEjemplo(page)
  await page.getByRole('button', { name: /^Guardar( caso)?$/ }).first().click()
  const nombrar = page.getByRole('dialog', { name: 'Guardar el caso' })
  await nombrar.getByLabel('Nombre del caso').fill(NOMBRE)
  await nombrar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText(`Caso guardado: ${NOMBRE}`).first()).toBeVisible()

  // De la baja a la descarga: el foco queda en el botón.
  await page.goto(`${WEB}/cuenta`)
  await page.getByRole('button', { name: 'descargá una copia de todo' }).click()
  const boton = page.getByRole('button', { name: 'Descargar una copia' })
  await expect(boton).toBeFocused()
  await page.keyboard.press('Enter')
  const copia = page.getByRole('form', { name: 'Descargar todo lo del estudio' })
  await expect(copia.getByLabel('Contraseña')).toBeFocused()
  await copia.getByLabel('Contraseña').fill('no-es-la-contrasena')
  await copia.getByRole('button', { name: 'Descargar' }).click()
  await expect(copia.getByRole('alert')).toHaveText('La contraseña no coincide con la de tu cuenta.')

  // Con la sesión vencida, ingresa y la descarga sigue sola.
  await page.context().clearCookies()
  await copia.getByLabel('Contraseña').fill(CUENTA.contrasena)
  const bajada = page.waitForEvent('download')
  await copia.getByRole('button', { name: 'Descargar' }).click()
  await reingresar(page)
  const archivo = await bajada
  expect(archivo.suggestedFilename()).toMatch(/^iusia-estudio-\d{4}-\d{2}-\d{2}\.zip$/)
  await expect(page.getByText(/^Descargaste la copia\. Tiene datos personales/)).toBeVisible()
  await expect(boton).toBeFocused()
  expect(page.url()).not.toContain(CUENTA.contrasena)

  // Adentro está lo mismo que muestra la API.
  const archivos = abrirZip(await archivo.path())
  const { casos } = await pedir<{ casos: { id: string; nombre: string }[] }>(page, '/v1/casos?limite=100')
  const { id } = casos.find(({ nombre }) => nombre === NOMBRE)!
  const todo = JSON.parse(archivos[`casos/copia-ficticia-ana-${id}.json`]) as { caso: object; constancias: { id: string }[] }
  expect(todo.caso).toEqual(await pedir(page, `/v1/casos/${id}`))
  expect(todo.constancias[0]).toEqual(await pedir(page, `/v1/casos/${id}/constancias/${todo.constancias[0].id}`))
  const deTodo = JSON.parse(archivos['estudio.json']) as { casos: number; estudio: object }
  expect(deTodo.estudio).toEqual(await pedir(page, '/v1/estudio'))
  expect(Object.keys(archivos).filter((nombre) => nombre.startsWith('casos/'))).toHaveLength(deTodo.casos)
  expect(archivos['LEEME.txt']).toContain('Guardalo en un lugar seguro')

  // La base es una para toda la corrida, y otras pruebas cuentan los casos del estudio.
  await pedir(page, `/v1/casos/${id}/archivo`, { method: 'POST' })
  await pedir(page, `/v1/casos/${id}`, { method: 'DELETE' })
})
