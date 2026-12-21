import { expect, test } from './fixtures'
import metodos from '../../../contracts/ejemplos/metodos-ingreso.json' with { type: 'json' }
import montos from '../../../contracts/ejemplos/montos-2026-11.json' with { type: 'json' }
import haber from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/conciliacion.resultado.json' with { type: 'json' }
import solicitud from '../../../contracts/ejemplos/conciliacion.solicitud.json' with { type: 'json' }
import salud from '../../../contracts/ejemplos/salud.json' with { type: 'json' }
import sesion from '../../../contracts/ejemplos/sesion.json' with { type: 'json' }
import { generarDetalle } from './detalleGenerado'

/**
 * E2-04 con el lector de verdad: un PDF inventado de dos páginas da la solicitud del ejemplo del contrato. La API se
 * responde acá, así que se ve exactamente qué sale del navegador: un pedido inesperado hace fallar la prueba.
 */
const lecturas: Record<string, unknown> = {
  '/v1/sesion': sesion.value, '/v1/cuentas/metodos': metodos.value, '/v1/salud': salud.value, '/v1/montos/2026-11': montos.value,
  '/v1/casos': { casos: [], siguiente: null },
}

let archivos: Awaited<ReturnType<typeof generarDetalle>>
test.beforeAll(async ({ browser }) => { archivos = await generarDetalle(browser) })

let inesperados: string[] = []
let cuerpos: string[] = []
test.beforeEach(async ({ page, context, baseURL }) => {
  inesperados = []
  cuerpos = []
  await context.route('**/*', async (route) => {
    const pedido = route.request()
    const url = new URL(pedido.url())
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
    if (url.origin === baseURL && pedido.method() === 'GET') {
      if (!url.pathname.startsWith('/v1/')) return route.continue()
      if (url.pathname in lecturas) return route.fulfill({ json: lecturas[url.pathname] })
    }
    if (url.origin === baseURL && pedido.method() === 'POST') {
      if (url.pathname === '/v1/haber-inicial') return route.fulfill({ json: haber.value })
      if (url.pathname === '/v1/conciliacion') {
        cuerpos.push(pedido.postData() ?? '')
        return route.fulfill({ json: resultado.value })
      }
    }
    // El borrador del caso se guarda solo: acá no hay servidor y no interesa.
    if (url.pathname.startsWith('/v1/casos')) {
      cuerpos.push(pedido.postData() ?? '')
      return route.fulfill({ status: 503, json: { codigo: 'ERROR', mensaje: 'Sin servidor.' } })
    }
    inesperados.push(`${pedido.method()} ${url.pathname}`)
    await route.abort()
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/inicio')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-ficticio.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(solicitud.value.haber_inicial)),
  })
  await page.getByRole('link', { name: 'Comparar con lo que otorgó ANSES' }).click()

})

test('un PDF completa los datos, y al servidor van solo los valores', async ({ page }) => {
  const { pdf } = archivos
  await page.getByLabel('Elegir el documento').setInputFiles(pdf)
  const dialogo = page.getByRole('dialog', { name: 'Revisar el detalle del beneficio' })
  await expect(dialogo.getByLabel('PAP', { exact: true })).toHaveValue(solicitud.value.detalle_beneficio.pap)
  await expect(dialogo.getByText('Meses encontrados: 35')).toBeVisible()
  await expect(dialogo.getByLabel('Columna 1')).toHaveValue('remuneracion')
  await expect(dialogo.getByLabel('Columna 3')).toHaveValue('actualizada')

  // Cancelar no cambia nada.
  await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page.getByText('No se cambió nada.')).toBeVisible()
  await expect(page.getByLabel('PBU', { exact: true })).toHaveValue('')

  await page.getByLabel('Elegir el documento').setInputFiles(pdf)
  await dialogo.getByRole('button', { name: /Ver en el original: Mes 11\/2023/ }).click()
  await expect(dialogo.getByRole('figure').or(dialogo.locator('.visor-documento')).first()).toBeVisible()
  await dialogo.getByRole('button', { name: 'Usar estos datos' }).click()
  await expect(page.getByText('35 meses cargados')).toBeVisible()
  await expect(page.getByText('Documento, pág. 1').first()).toBeVisible()

  await page.getByRole('button', { name: 'Comparar con ANSES' }).click()
  await expect(page.getByRole('heading', { name: 'Iusia calcula más que lo que otorgó ANSES' })).toBeVisible()
  expect(cuerpos.map((cuerpo) => { try { return JSON.parse(cuerpo) } catch { return undefined } })).toContainEqual(solicitud.value)
  // Ni el nombre, ni el CUIL, ni el archivo salen del navegador.
  for (const cuerpo of cuerpos) expect(cuerpo).not.toMatch(/FICTICIA|20-00000000|\.pdf/i)
  expect(inesperados).toEqual([])
})

test('una foto se lee, avisa que hay que compararla y no completa nada sin confirmar', async ({ page }) => {
  await page.getByLabel('Elegir el documento').setInputFiles(archivos.foto)
  const dialogo = page.getByRole('dialog', { name: 'Revisar el detalle del beneficio' })
  await expect(dialogo).toBeVisible({ timeout: 60_000 })
  await expect(dialogo.getByText(/^Se leyó de una imagen: comparalo con el original/)).toBeVisible()
  // El reconocimiento puede partir un número: ese mes no se adivina, se avisa cuál es. Entre los dos están los 14.
  const encontrados = Number((await dialogo.getByText(/^Meses encontrados:/).textContent())?.match(/\d+/)?.[0])
  expect(encontrados).toBeGreaterThanOrEqual(12)
  if (encontrados < 14) await expect(dialogo.getByText(/^No se tom(ó|aron) .*\d{2}\/\d{4} \(pág\. 1\)/)).toBeVisible()
  await expect(dialogo.getByLabel('Haber inicial', { exact: true })).toHaveValue(solicitud.value.detalle_beneficio.haber_inicial)
  await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(page.getByLabel('Haber inicial', { exact: true })).toHaveValue('')
  expect(inesperados).toEqual([])
})
