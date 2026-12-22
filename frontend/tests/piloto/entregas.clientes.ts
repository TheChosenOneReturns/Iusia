import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { hojasDelPdf } from '../e2e/informe'
import { expect, ingresar, pedir, persona, sumar, test } from './pasos'
import { WEB } from './servidor'

/**
 * E4-03 contra FastAPI, con tres cuentas del mismo estudio. Es la aceptación del Plan maestro: el enlace pide la cuenta,
 * respeta los permisos y abre lo que se entregó, aunque después se haya vuelto a calcular.
 */
interface CasoApi { id: string }
interface EntregaApi { id: string; vigente: boolean; recuperable: boolean }
/** La base es la de toda la corrida: este nombre separa su caso de los de las otras pruebas. */
const NOMBRE = 'Entregado Ficticio, Juan'
const BRUNO = persona('Bruno Ficticio', 'bruno.entregas@ejemplo.test')
const ELENA = persona('Elena Ficticia', 'elena.entregas@ejemplo.test')
const NOTA = 'Conviene iniciar el trámite antes de marzo.'
const ANTES = '$ 1.253.182,22'
const DESPUES = '$ 999.999,99'
type Resultado = { resultado: { haber_inicial: string } }
const { value: RESULTADO } = JSON.parse(readFileSync(new URL('../../../contracts/ejemplos/caso-resultado.solicitud.json', import.meta.url), 'utf8')) as { value: Resultado }

/** Lo que sale en el papel: el texto que queda a la vista al imprimir y cuántas hojas son. */
async function papel(page: Page) {
  await page.emulateMedia({ media: 'print', reducedMotion: 'reduce' })
  const texto = await page.locator('.hoja-resumen, .entrega-portada, .entrega-seccion').allInnerTexts()
  const hojas = await hojasDelPdf(page)
  await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' })
  return { texto: texto.map((parte) => parte.replace(/\s+/g, ' ').trim()), hojas }
}

test('el enlace abre lo que se entregó después de recalcular, y solo a quien puede ver el caso', async ({ page: laura, browser, servidor }) => {
  test.setTimeout(120_000)
  await laura.addInitScript(() => { window.print = () => undefined })
  await ingresar(laura)
  const bruno = await sumar(laura, browser, servidor, BRUNO)
  const elena = await sumar(laura, browser, servidor, ELENA)
  const { id } = await pedir<CasoApi>(laura, '/v1/casos', { method: 'POST', cuerpo: { nombre: NOMBRE, tramite: 'jubilacion_ordinaria', reservado: true } })
  const ruta = `/v1/casos/${id}`
  const calcular = (haber = RESULTADO.resultado.haber_inicial) => pedir(laura, `${ruta}/resultados/haber_inicial`, {
    method: 'PUT', cuerpo: { ...RESULTADO, resultado: { ...RESULTADO.resultado, haber_inicial: haber }, constancias: [] },
  })
  await calcular()
  const { integrantes } = await pedir<{ integrantes: { id: string; correo: string }[] }>(laura, '/v1/estudio/integrantes')
  const idDe = (correo: string) => integrantes.find((integrante) => integrante.correo === correo)!.id
  await pedir(laura, `${ruta}/accesos/${idDe(BRUNO.correo)}`, { method: 'PUT', cuerpo: { nivel: 'lectura' } })

  // Laura imprime los dos documentos, con su recomendación recién escrita: la copia espera a que quede guardada.
  await laura.goto(`${WEB}/casos/${id}`)
  await laura.getByRole('button', { name: /Ver resultado/ }).click()
  await laura.getByRole('main').getByRole('button', { name: 'Entregar' }).click()
  await laura.getByRole('button', { name: 'Entregar el expediente' }).click()
  const entregar = laura.getByRole('dialog', { name: 'Entregar' })
  await entregar.getByRole('radio', { name: 'Resumen para el cliente' }).check()
  await entregar.getByRole('button', { name: 'Ver el resumen para imprimir' }).click()
  await laura.waitForURL('**/entrega?documento=resumen')
  await laura.locator('html:not([data-nav-direction])').waitFor()
  await laura.getByRole('button', { name: 'Los dos' }).click()
  await expect(laura.getByRole('button', { name: 'Los dos' })).toHaveAttribute('aria-pressed', 'true')
  await laura.getByLabel('Recomendación del estudio (opcional)').fill(NOTA)
  const anotada = laura.waitForResponse((r) => r.url().endsWith(`${ruta}/entregas`) && r.request().method() === 'POST')
  await laura.getByRole('button', { name: 'Imprimir o guardar PDF' }).click()
  const respuesta = await anotada
  expect(respuesta.status()).toBe(201)
  const { id: entrega } = await respuesta.json() as EntregaApi
  const original = await papel(laura)
  expect(original.texto.join(' ')).toContain(NOTA)
  expect(original.texto.join(' ')).toContain(ANTES)

  // Se vuelve a calcular y se entrega de nuevo: la primera tiene que seguir igual.
  await laura.waitForTimeout(1100)
  await calcular('999999.99')
  const enlace = `${WEB}/casos/${id}/entregas/${entrega}`

  // Bruno puede ver el caso: el enlace le pide la cuenta y abre en la etapa.
  const suCorreo = bruno.getByLabel('Correo')
  await bruno.context().clearCookies()
  await bruno.goto(`${enlace}#entrega-haber`)
  await suCorreo.fill(BRUNO.correo)
  await bruno.getByLabel('Contraseña', { exact: true }).fill(BRUNO.contrasena)
  await bruno.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await bruno.waitForURL(`${enlace}#entrega-haber`)
  await expect(bruno.getByRole('heading', { level: 2, name: '1. Haber inicial' })).toBeInViewport()
  await expect(bruno.getByText('De un cálculo anterior')).toHaveCount(1)
  const cambios = bruno.getByRole('table', { name: 'Después se volvió a calcular' })
  await expect(cambios.getByRole('row', { name: /Haber inicial/ })).toContainText(ANTES)
  await expect(cambios.getByRole('row', { name: /Haber inicial/ })).toContainText(DESPUES)
  await expect(bruno.getByText('El último cálculo todavía no se entregó.')).toBeVisible()
  const copia = await papel(bruno)
  expect(copia).toEqual(original)
  // El margen dice qué es: una copia de otro día no se tiene que confundir con el documento de hoy.
  const margenes = await bruno.locator('style').allTextContents()
  expect(margenes.join('\n')).toMatch(new RegExp(`Iusia · ${NOMBRE}".*Resumen y expediente técnico · copia de lo entregado el`))

  // Mirarla y volver a imprimirla no anota nada: Bruno tiene solo lectura.
  await bruno.evaluate(() => { window.print = () => undefined })
  await bruno.getByRole('button', { name: 'Volver a imprimir' }).click()
  const { entregas } = await pedir<{ entregas: EntregaApi[] }>(bruno, `${ruta}/entregas`)
  expect(entregas.map(({ id: cual, vigente, recuperable }) => [cual, vigente, recuperable])).toEqual([[entrega, false, true]])

  // Elena no: ni con el enlace se entera de qué caso es.
  await elena.goto(enlace)
  await expect(elena.getByText(/se haya borrado o que no tengas acceso/)).toBeVisible()
  await expect(elena.locator('body')).not.toContainText(NOMBRE)

  // Le quitan el acceso a Bruno: el enlace deja de abrir.
  await pedir(laura, `${ruta}/accesos/${idDe(BRUNO.correo)}`, { method: 'DELETE' })
  await bruno.goto(enlace)
  await expect(bruno.getByText(/se haya borrado o que no tengas acceso/)).toBeVisible()

  // Desde la portada, Laura entrega el cálculo nuevo y la entrega vieja lleva a esa.
  await laura.goto(`${WEB}/casos/${id}`)
  await laura.getByRole('button', { name: /Ver resultado/ }).click()
  await laura.getByRole('main').getByRole('button', { name: 'Entregar' }).click()
  const otra = laura.waitForResponse((r) => r.url().endsWith(`${ruta}/entregas`) && r.request().method() === 'POST')
  await laura.getByRole('button', { name: 'Imprimir / Guardar PDF' }).click()
  const { id: nueva } = await (await otra).json() as EntregaApi
  await laura.goto(`${WEB}/casos/${id}`)
  const cuadro = laura.getByRole('region', { name: 'Entregas' })
  await cuadro.getByRole('link', { name: /^Abrir Los dos|^Abrir Resumen/ }).click()
  await laura.waitForURL(enlace)
  await laura.getByRole('link', { name: 'Abrir la entrega del último cálculo' }).click()
  await laura.waitForURL(`${WEB}/casos/${id}/entregas/${nueva}`)
  await expect(laura.getByText('Del último cálculo')).toBeVisible()
  await expect(laura.locator('.entrega-seccion')).toContainText(DESPUES)

  // Los demás recorridos usan el mismo estudio: queda como estaba. Con el caso se va la copia.
  await pedir(laura, `${ruta}/archivo`, { method: 'POST' })
  await pedir(laura, ruta, { method: 'DELETE' })
  await laura.goto(enlace)
  await expect(laura.getByText(/se haya borrado o que no tengas acceso/)).toBeVisible()
  for (const correo of [BRUNO.correo, ELENA.correo]) await pedir(laura, `/v1/estudio/integrantes/${idDe(correo)}`, { method: 'DELETE' })
  for (const page of [bruno, elena]) await page.context().close()
})
