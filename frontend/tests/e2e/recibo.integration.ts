import { expect, test, type Page } from './fixtures'
import resultado from '../../../contracts/ejemplos/recibo.resultado.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/recibo.solicitud.json' with { type: 'json' }
import { generarRecibo } from './reciboGenerado'

// E2-02 contra el motor: del recibo a la liquidación, con el lector de verdad.

const API = 'http://localhost:8000'
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Revisar el recibo' })
const respuesta = (page: Page, ruta: string) => page.waitForResponse((r) => r.url() === API + ruta && r.request().method() === 'POST')
const sumar = (page: Page) => dialogo(page).getByRole('button', { name: /^(Sumar a los haberes percibidos|Reemplazar 11\/2026)$/ })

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
