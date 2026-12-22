import { expect, test, type Request } from '@playwright/test'
import sesion from '../../../contracts/ejemplos/sesion.json' with { type: 'json' }
import metodos from '../../../contracts/ejemplos/metodos-ingreso.json' with { type: 'json' }
import salud from '../../../contracts/ejemplos/salud.json' with { type: 'json' }
import montos from '../../../contracts/ejemplos/montos-2026-11.json' with { type: 'json' }
import caso from '../../../contracts/ejemplos/caso-borrador.json' with { type: 'json' }
import { historiaFicticia } from '../unit/historiaFicticia'

const lecturas: Record<string, unknown> = {
  '/v1/sesion': sesion.value,
  '/v1/cuentas/metodos': metodos.value,
  '/v1/salud': salud.value,
  '/v1/montos/2026-11': montos.value,
  // «Retomar el caso» busca al llegar si hay uno reciente.
  '/v1/casos': { casos: [], siguiente: null },
}

test('la lectura es local y el borrador solo incorpora los datos confirmados', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(90000)
  // Chromium produce el PDF y la foto en memoria. No se usa un expediente ni se simula el lector.
  const generador = await browser.newPage()
  const filas = historiaFicticia()
  const paginas = [1, 2, 3].map((numero) =>
    '<section>' + filas.filter((fila) => fila.page === numero)
      .map((fila) => '<div>' + fila.text + '</div>').join('') + '</section>',
  )
  await generador.setContent('<style>section{break-after:page}div{font:12px/17px monospace;white-space:pre}</style>' + paginas.join(''))
  const pdf = { name: 'original-e103.pdf', mimeType: 'application/pdf', buffer: await generador.pdf({ width: '1100px', height: '1240px' }) }
  const foto = { name: 'original-e103.png', mimeType: 'image/png', buffer: await generador.screenshot({ clip: { x: 0, y: 0, width: 1000, height: 660 } }) }
  await generador.close()

  const escrituras: Request[] = []
  const inesperadas: string[] = []
  let modelo = false
  await context.route('**/*', async (route) => {
    const pedido = route.request()
    const url = new URL(pedido.url())
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
    if (url.origin !== baseURL) {
      inesperadas.push('Origen ajeno a la aplicación')
      return route.abort()
    }
    const ruta = url.pathname
    if (/original-e103|00000000|ficticia/i.test(decodeURIComponent(url.href))) inesperadas.push('Datos en URL')
    if (ruta.endsWith('/spa.traineddata.gz')) modelo = true
    if (pedido.method() === 'GET' && !pedido.postDataBuffer()) {
      if (!ruta.startsWith('/v1/')) return route.continue()
      if (ruta in lecturas) return route.fulfill({ json: lecturas[ruta] })
    } else {
      escrituras.push(pedido)
      const crea = pedido.method() === 'POST' && ruta === '/v1/casos'
      const edita = pedido.method() === 'PATCH' && ruta === '/v1/casos/' + caso.value.id
      if (crea || edita) {
        const json = { ...caso.value, ...pedido.postDataJSON(), version: escrituras.length }
        return route.fulfill({ status: crea ? 201 : 200, json })
      }
    }
    inesperadas.push(pedido.method() + ' ' + ruta)
    await route.abort()
  })

  await page.goto('/caso')
  const archivo = page.getByLabel('Elegir el archivo')
  const confirmar = page.getByRole('button', { name: 'Agregar al caso' })
  const descartar = page.getByRole('button', { name: 'Descartar la lectura' })
  const nombre = page.getByRole('checkbox', { name: /Nombrar el caso/ })
  const sinEnvios = async () => {
    // Superar deliberadamente los 1500 ms de ESPERA_AUTOGUARDADO.
    await page.waitForTimeout(1800)
    expect(inesperadas).toEqual([])
    expect(escrituras).toHaveLength(0)
  }
  await expect(archivo).toHaveAccessibleDescription(/navegador.*autoguardado.*servidor/)
  await archivo.setInputFiles(foto)
  await page.getByRole('button', { name: 'Cancelar la lectura' }).click()
  await expect(page.getByText('Lectura cancelada.')).toBeVisible()
  await sinEnvios()

  await archivo.setInputFiles(foto)
  await expect(descartar).toBeVisible({ timeout: 45000 })
  expect(modelo).toBe(true)
  await descartar.click()
  await sinEnvios()

  await archivo.setInputFiles(pdf)
  await expect(nombre).not.toBeChecked()
  await nombre.check()
  await sinEnvios()
  await descartar.click()
  await sinEnvios()

  await archivo.setInputFiles(pdf)
  await expect(nombre).not.toBeChecked()
  await page.getByRole('tab', { name: /^Remuneraciones/ }).click()
  await page.getByRole('checkbox', { name: /^Elegir 06\/2026/ }).uncheck()
  await expect(confirmar).toHaveAccessibleDescription(/antes de calcular/)
  await sinEnvios()
  await confirmar.click()
  await expect.poll(() => escrituras.length).toBe(1)
  await page.getByLabel(/^Fecha de nacimiento/).fill('1960-01-16')
  await expect.poll(() => escrituras.length).toBe(2)
  expect(inesperadas).toEqual([])
  // El borrador automático no tiene nombre: «Guardar caso» lo pide antes (E1-06).
  await page.getByRole('button', { name: 'Guardar caso' }).click()
  const guardar = page.getByRole('dialog', { name: 'Guardar el caso' })
  await guardar.getByLabel('Nombre del caso').fill('Expediente 12')
  await guardar.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => escrituras.length).toBe(3)
  expect(escrituras.map((r) => r.method())).toEqual(['POST', 'PATCH', 'PATCH'])
  for (const pedido of escrituras) {
    expect(pedido.headers()['content-type']).toContain('application/json')
    expect(pedido.postData()).not.toMatch(/original-e103|%PDF-|00000000|30-22222222-2|Persona Ficticia|EMPRESA DOS|1500000\.00|mujer/i)
    const campos = pedido.postDataJSON().borrador.fields
    expect(campos['carga.servicios']).toHaveLength(4)
    expect(campos['carga.remuneraciones']).toHaveLength(9)
    expect(campos['carga.remuneraciones'].some((fila: { periodo: string }) => fila.periodo === '2026-06')).toBe(false)
    expect(campos['carga.datos'].fecha_cese).toBe('2026-10-31')
    expect(campos['carga.nombre']).toBeUndefined()
  }
})
