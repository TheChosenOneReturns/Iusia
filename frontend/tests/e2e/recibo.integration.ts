import { expect, test, type Page } from './fixtures'
import resultado from '../../../contracts/ejemplos/recibo.resultado.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/recibo.solicitud.json' with { type: 'json' }
import { generarRecibo } from './reciboGenerado'

// E2-02 contra el motor: del recibo a la liquidación, con el lector de verdad.

const API = 'http://localhost:8000'
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Revisar el recibo' })
const respuesta = (page: Page, ruta: string) => page.waitForResponse((r) => r.url() === API + ruta && r.request().method() === 'POST')
const sumar = (page: Page) => dialogo(page).getByRole('button', { name: /^(Sumar a los haberes percibidos|Reemplazar 11\/2026)$/ })

test('E2-03 · lote con PDF de dos meses, duplicado, reemplazo y un archivo ilegible', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const original = await browser.newPage()
  const recibo = (mes: string, monto: string) => `<section style="break-after:page">
    <h1>RECIBO DE HABERES · EJEMPLO FICTICIO</h1><p>APELLIDO Y NOMBRE: PERSONA FICTICIA</p>
    <p>CUIL: 27-00000000-1</p><p>MENSUAL ${mes}/2026</p>
    <p>001001 PRESTACIÓN BÁSICA UNIVERSAL   ${monto},00</p><p>NETO A COBRAR   ${monto},00</p>
  </section>`
  async function pdf(name: string, html: string) {
    await original.setContent(html)
    return { name, mimeType: 'application/pdf', buffer: await original.pdf() }
  }
  const octubre = recibo('10', '200.000')
  const archivos = [
    await pdf('persona-dos-meses.pdf', octubre + recibo('12', '220.000')),
    await pdf('persona-copia.pdf', octubre),
    await pdf('persona-otro.pdf', recibo('12', '230.000')),
    { name: 'persona-ilegible.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF truncado') },
  ]
  await original.close()
  const pedidos: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/v1/recibo') && r.method() === 'POST') pedidos.push(r.postData() ?? '')
  })
  await page.goto('/inicio')
  await page.getByRole('link', { name: /Tengo un recibo/ }).click()
  await page.getByLabel('Importar lote').setInputFiles(archivos)
  const lote = page.getByRole('dialog', { name: 'Revisar lote de recibos' })
  const accion = (name: string) => lote.getByRole('button', { name, exact: true })
  await expect(lote).toBeVisible({ timeout: 45000 })
  await expect(lote).toContainText('Posible duplicado del recibo 1')
  await expect(lote).toContainText('Sin lectura útil')
  await expect(lote).toContainText('11/2026')
  expect(pedidos).toHaveLength(0)
  await accion('Clasificar lote').click()
  await expect(lote).toContainText('Haber del mes · $ 230.000,00')
  expect(pedidos).toHaveLength(3)
  expect(pedidos.join('')).not.toMatch(/PERSONA|CUIL|27-00000000|\.pdf|archivo|lineas|page/i)
  for (const i of [1, 2]) {
    await accion(`Revisar recibo ${i}`).click()
    await dialogo(page).getByRole('button', { name: 'Confirmar para el lote' }).click()
  }
  await expect(accion('Aplicar lote')).toBeDisabled()
  await accion('Omitir recibo 3').click()
  await accion('Revisar recibo 4').click()
  await expect(dialogo(page)).toContainText('Haber · Cargado $ 220.000,00 · Recibo $ 230.000,00')
  await dialogo(page).getByRole('button', { name: 'Reemplazar 12/2026' }).click()
  await accion('Omitir recibo 5').click()
  await expect(lote).toContainText('Confirmados · 2')
  await accion('Aplicar lote').click()
  await expect(page.getByLabel(/^Importe percibido/)).toHaveCount(2)
  await expect(page.getByLabel('Importe percibido 1')).toHaveValue('200000.00')
  await expect(page.getByLabel('Importe percibido 2')).toHaveValue('230000.00')
  await expect(page.getByText(/Lote 1, archivo 3/)).toContainText('Reemplazó el cobro anterior')
  await expect(page.getByRole('status').filter({ hasText: 'Períodos sin cargar' })).toContainText('11/2026')
  expect(pedidos).toHaveLength(3)
})

test('un recibo en PDF llega hasta la liquidación calculada', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const { pdf } = await generarRecibo(browser)
  await page.goto('/inicio')
  await expect(page.getByLabel('Modo Integración', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: /Tengo un recibo/ }).click()
  await page.getByLabel('Elegir el recibo').setInputFiles(pdf)
  await expect(dialogo(page)).toBeVisible({ timeout: 30_000 })

  const clasificado = respuesta(page, '/v1/recibo')
  await dialogo(page).getByRole('button', { name: 'Clasificar los conceptos' }).click()
  const recibo = await clasificado
  expect(recibo.request().postDataJSON()).toEqual(solicitud.value)
  expect(await recibo.json()).toEqual(resultado.value)
  await sumar(page).click()
  await expect(page.getByText('Se sumó 11/2026: $ 608.182,22.')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Haber percibido 1', exact: true })).toContainText('Recibo confirmado · pág. 1 · Fuera del cobro · Descuento')

  await page.getByRole('button', { name: 'Atrás' }).click()
  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Haber inicial judicial/).fill('700000')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-12-01')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-12-10')
  await page.getByRole('button', { name: 'Continuar' }).click()
  const liquidada = respuesta(page, '/v1/liquidacion')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const liquidacion = await liquidada
  expect(liquidacion.status()).toBe(200)
  expect(liquidacion.request().postDataJSON().cobrado).toEqual([{ periodo: '2026-11', monto: '608182.22' }])
  expect((await liquidacion.json()).meses[0].haber_cobrado).toBe('608182.22')
})

test('a mano: lo dudoso queda pendiente, se decide y se puede corregir el mes ya cargado', async ({ page }) => {
  await page.goto('/inicio')
  await page.getByRole('link', { name: /Tengo un recibo/ }).click()
  await page.getByRole('button', { name: 'Cargarlo a mano' }).click()
  const cargar = async (n: number, concepto: string, importe: string, signo?: string) => {
    if (n > 1) await dialogo(page).getByRole('button', { name: 'Agregar un renglón' }).click()
    await dialogo(page).getByRole('textbox', { name: `Concepto ${n}` }).fill(concepto)
    await dialogo(page).getByRole('textbox', { name: `Importe ${n}` }).fill(importe)
    if (signo) await dialogo(page).getByLabel(`En el recibo ${n}`).selectOption(signo)
  }
  await dialogo(page).getByLabel(/^Mes del recibo/).fill('2026-11')
  await cargar(1, 'P.B.U.', '200.000,00')
  await cargar(2, 'Reparación Histórica', '50.000,00')
  // Un signo al revés: ANSES define la obra social como un descuento.
  await cargar(3, 'Obra social', '6.000,00')
  await dialogo(page).getByRole('textbox', { name: 'Neto a cobrar' }).fill('244.000,00')
  await dialogo(page).getByRole('button', { name: 'Clasificar los conceptos' }).click()
  await expect(dialogo(page).getByText('Falta resolver')).toBeVisible()
  await expect(dialogo(page).getByRole('listitem').filter({ hasText: 'lo define como un descuento' }).first()).toBeVisible()
  await expect(sumar(page)).toBeDisabled()

  await dialogo(page).getByLabel('En el recibo 3').selectOption('Resta')
  await dialogo(page).getByLabel('Va a 2').selectOption('Haber del mes')
  await expect(dialogo(page).locator('strong', { hasText: '$ 250.000,00' })).toBeVisible()
  await expect(dialogo(page).getByText('Los importes dan el neto del recibo: $ 244.000,00.')).toBeVisible()
  await sumar(page).click()
  await expect(page.getByText('Se sumó 11/2026: $ 250.000,00.')).toBeVisible()

  // El mismo mes otra vez, con otro importe: avisa y reemplaza, no lo duplica.
  await page.getByRole('button', { name: 'Cargarlo a mano' }).click()
  await dialogo(page).getByLabel(/^Mes del recibo/).fill('2026-11')
  await cargar(1, 'Haber mensual', '260.000,00')
  await dialogo(page).getByRole('button', { name: 'Clasificar los conceptos' }).click()
  await expect(dialogo(page).getByText('Si reemplazás 11/2026, cambian estos importes')).toBeVisible()
  await expect(dialogo(page)).toContainText('Haber · Cargado $ 250.000,00 · Recibo $ 260.000,00')
  await expect(sumar(page)).toBeDisabled()
  await dialogo(page).getByRole('checkbox', { name: 'Comparé los importes con el recibo' }).check()
  await sumar(page).click()
  await expect(page.getByLabel(/^Importe percibido/)).toHaveCount(1)
  await expect(page.getByLabel(/^Importe percibido/)).toHaveValue('260000.00')
  await expect(page.getByText('Recibo cargado a mano · Reemplazó el cobro anterior')).toBeVisible()
})
