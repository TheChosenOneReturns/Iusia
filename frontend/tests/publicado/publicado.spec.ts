import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { abrirEjemplo } from '../e2e/abrirEjemplo'
import { historiaFicticia } from '../unit/historiaFicticia'

const CUENTA = {
  nombre: 'Laura Ficticia', correo: `publicado-${randomBytes(4).toString('hex')}@ejemplo.test`,
  contrasena: `Publicado-${randomBytes(9).toString('hex')}-7`,
}

/** El último enlace de los correos. El entorno de prueba los escribe en el registro en lugar de enviarlos. */
async function enlace(ruta: string) {
  for (let intento = 0; intento < 40; intento += 1) {
    const registro = execSync(process.env.IUSIA_REGISTRO!, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const encontrado = [...registro.matchAll(new RegExp(`${ruta}#token=[\\w-]+`, 'g'))].at(-1)
    if (encontrado) return encontrado[0]
    await new Promise((seguir) => setTimeout(seguir, 250))
  }
  throw new Error(`El servidor no escribió un enlace a ${ruta}.`)
}

/**
 * Todo lo que el navegador informa como error. Ahí aparecen los bloqueos de la política de seguridad, también los de
 * los procesos que leen los documentos.
 */
const escuchar = (page: Page, errores: string[]) => {
  page.on('pageerror', (error) => errores.push(`${new URL(page.url()).pathname}: ${error.message}`))
  page.on('console', (mensaje) => {
    // El lector de fotos informa por ahí la resolución que calculó.
    if (mensaje.type() === 'error' && !/^Estimating resolution/.test(mensaje.text())) errores.push(`${new URL(page.url()).pathname}: ${mensaje.text()}`)
  })
}

type Sesion = Awaited<ReturnType<BrowserContext['storageState']>>
const test = base.extend<{ sinErrores: void }, { sesion: Sesion }>({
  /** La cuenta de la corrida, creada desde la pantalla con el enlace del correo. */
  sesion: [async ({ browser }, usar, info) => {
    const { baseURL, contextOptions } = info.project.use
    const contexto = await browser.newContext({ ...contextOptions, baseURL, ignoreHTTPSErrors: true })
    const page = await contexto.newPage()
    await page.goto('/crear-cuenta')
    await page.getByLabel('Nombre y apellido').fill(CUENTA.nombre)
    await page.getByLabel('Correo').fill(CUENTA.correo)
    await page.getByLabel('Contraseña', { exact: true }).fill(CUENTA.contrasena)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Crear la cuenta', exact: true }).click()
    await expect(page.getByText(CUENTA.correo)).toBeVisible()
    await page.goto(await enlace('/verificar'))
    await page.waitForURL((url) => url.pathname !== '/verificar')
    const sesion = await contexto.storageState()
    await contexto.close()
    await usar(sesion)
  }, { scope: 'worker' }],
  storageState: ({ sesion }, usar) => usar(sesion),
  sinErrores: [async ({ page }, usar) => {
    const errores: string[] = []
    escuchar(page, errores)
    await usar()
    expect(errores).toEqual([])
  }, { auto: true }],
})

const PANTALLAS = [
  '/', '/inicio', '/caso', '/derecho', '/encuadre', '/haber-inicial', '/conciliacion', '/retiro-invalidez', '/pension',
  '/movilidad', '/moratoria', '/comparativo', '/liquidacion', '/calculadoras', '/indices', '/casos', '/clientes',
  '/agenda', '/cuenta', '/entrega', '/verificacion', '/ingresar',
]

test('cada pantalla se abre por su dirección, sin que la política de seguridad bloquee nada', async ({ page }) => {
  for (const pantalla of PANTALLAS) {
    const respuesta = await page.goto(pantalla)
    expect(respuesta?.status(), pantalla).toBe(200)
    expect(respuesta?.headers()['content-security-policy'], pantalla).toContain("default-src 'none'")
    await expect(page.locator('h1').first(), pantalla).toBeVisible()
    expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px "IBM Plex Sans"'))), pantalla).toBe(true)
  }
})

test('el tema elegido se aplica antes de pintar', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('iusia-tema', 'dark'))
  // Sin la aplicación, lo único que puede aplicarlo es el script de la página.
  await page.route('**/assets/*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }))
  await page.goto('/inicio')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.unrouteAll()
  await page.goto('/inicio')
  await expect(page.locator('h1').first()).toBeVisible()
})

test('calcula, guarda con su constancia y entrega el PDF y la planilla', async ({ page, context }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await expect(page.getByText('$ 1.253.182,22').first()).toBeVisible()

  const planilla = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Entregar', exact: true }).click()
  await page.getByRole('button', { name: 'Descargar Excel' }).click()
  expect((await planilla).suggestedFilename()).toMatch(/\.xlsx$/)

  await page.getByRole('button', { name: /^Guardar( caso)?$/ }).first().click()
  const guardar = page.getByRole('dialog', { name: 'Guardar el caso' })
  await guardar.getByLabel('Nombre del caso').fill('Caso Ficticio')
  await guardar.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Caso guardado: Caso Ficticio').first()).toBeVisible()

  // Con otra pestaña, solo con la cookie: lo guardado está en el servidor.
  const otra = await context.newPage()
  await otra.goto('/casos')
  await otra.getByRole('link', { name: /Caso Ficticio/ }).first().click()
  const pdf = otra.waitForEvent('download')
  await otra.getByRole('button', { name: /^Descargar el PDF sellado/ }).first().click()
  expect((await pdf).suggestedFilename()).toMatch(/\.pdf$/)

  const cookie = (await context.cookies()).find((c) => c.name === 'iusia_sesion')
  expect(cookie).toMatchObject({ secure: true, httpOnly: true, sameSite: 'Lax', path: '/v1' })
})

/** El original se dibuja al lado, con el renglón marcado. */
async function verOriginal(page: Page) {
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('tab', { name: /Remuneraciones/ }).click()
  await dialogo.getByRole('button', { name: /^Ver en el original: 06\/2026/ }).first().click()
  await expect(dialogo.locator('.visor-marca')).toBeVisible()
}

test('lee una Historia Laboral en PDF y en foto, dentro del navegador', async ({ page, browser }) => {
  const papel = await browser.newPage({ viewport: { width: 1100, height: 1240 }, deviceScaleFactor: 2 })
  const hojas = [1, 2, 3].map((n) => `<section>${historiaFicticia().filter((f) => f.page === n).map((f) => `<div>${f.text}</div>`).join('')}</section>`)
  const estilo = '<style>*{margin:0}section{width:1100px;height:1240px;padding:40px;box-sizing:border-box;break-after:page;background:white}div{font:600 15px/24px "Courier New",monospace;white-space:pre}</style>'
  await papel.setContent(estilo + hojas.join(''))
  const pdf = await papel.pdf({ width: '1100px', height: '1240px' })
  await papel.setContent(estilo + hojas[1])
  const foto = await papel.screenshot()
  await papel.close()

  await page.goto('/caso')
  const dialogo = page.getByRole('dialog')
  await page.getByLabel('Elegir el archivo').setInputFiles({ name: 'historia.pdf', mimeType: 'application/pdf', buffer: pdf })
  await expect(dialogo.getByText(/3 páginas · texto digital/)).toBeVisible()
  await verOriginal(page)

  await page.goto('/caso')
  await page.getByLabel('Elegir el archivo').setInputFiles({ name: 'historia.png', mimeType: 'image/png', buffer: foto })
  await expect(dialogo.getByText(/1 página · leída en parte con OCR/)).toBeVisible({ timeout: 100_000 })
  await verOriginal(page)
})
