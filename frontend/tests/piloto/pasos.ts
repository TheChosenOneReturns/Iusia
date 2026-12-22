import { expect, test as base, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { archivoDePlanilla } from '../e2e/planilla'
import { ADJUNTO, type Fila } from './registro'
import { API, Servidor } from './servidor'

const PILOTO = new URL('../../../docs/plan-maestro/piloto/', import.meta.url)
const leer = <T>(archivo: string) => JSON.parse(readFileSync(new URL(archivo, PILOTO), 'utf8')) as T

type Tramo = { desde: string; hasta: string; monto: string }
export interface CasoPiloto {
  id: string
  grupo: string
  titulo: string
  sexo: string
  nacimiento: string
  cese: string
  alta: string
  prestacion?: string
  hijos?: number
  servicios: { desde: string; hasta: string; regimen_diferencial?: string }[]
  remuneraciones?: Tramo[]
  promedio?: string
}
/** Los 20 recorridos y lo que da la cuenta hecha aparte (`control.py`): nada se calcula acá. */
export const caso = <T = object>(id: string) => {
  const encontrado = leer<{ casos: (CasoPiloto & T)[] }>('casos.json').casos.find((c) => c.id === id)
  if (!encontrado) throw new Error(`No existe el recorrido ${id}.`)
  return encontrado
}
export const esperado = <T = Record<string, string>>(id: string) => leer<Record<string, T>>('esperado.json')[id]

/** «1630409.57» → «$ 1.630.409,57», como texto. */
export const pesos = (monto: string) => {
  const [enteros, centavos] = monto.split('.')
  return `$ ${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${centavos}`
}
const meses = ({ desde, hasta, monto }: Tramo) => {
  const n = (periodo: string) => Number(periodo.slice(0, 4)) * 12 + Number(periodo.slice(5)) - 1
  return Array.from({ length: n(hasta) - n(desde) + 1 }, (_, i) => n(desde) + i)
    .map((m) => `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')};${monto}`)
}

/** La cuenta de la corrida: se crea desde la pantalla, con una contraseña que solo existe en esta base temporal. */
export const CUENTA = { nombre: 'Cuenta de Prueba', correo: 'piloto@ejemplo.test', contrasena: `Piloto-${randomBytes(9).toString('hex')}-7` }

export async function ingresar(page: Page, destino = '/casos', cuenta = CUENTA) {
  await page.goto(`/ingresar?volver=${encodeURIComponent(destino)}`)
  await page.getByLabel('Correo').fill(cuenta.correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(cuenta.contrasena)
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await page.waitForURL(`**${destino}`, { timeout: 15_000 })
}
/** Reingresa en el diálogo que aparece cuando la sesión venció. */
export async function reingresar(page: Page) {
  const dialogo = page.getByRole('dialog', { name: 'Tu sesión venció' })
  await dialogo.getByLabel('Contraseña').fill(CUENTA.contrasena)
  await dialogo.getByRole('button', { name: 'Volver a ingresar' }).click()
  await expect(dialogo).toHaveCount(0)
}

/** La API con la sesión del navegador. */
export const pedir = <T>(page: Page, ruta: string, opciones: { method?: string; cuerpo?: unknown } = {}) =>
  page.evaluate(async ([api, destino, { method = 'GET', cuerpo }]) => {
    const { csrf } = await (await fetch(`${api}/v1/sesion`, { credentials: 'include' })).json() as { csrf: string }
    const respuesta = await fetch(api + destino, {
      method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
    if (!respuesta.ok) throw new Error(`${destino}: ${await respuesta.text()}`)
    return (respuesta.status === 204 ? null : await respuesta.json()) as unknown
  }, [API, ruta, opciones] as const) as Promise<T>

/** Otra persona del estudio, con la contraseña de la corrida. */
export const persona = (nombre: string, correo: string) => ({ nombre, correo, contrasena: CUENTA.contrasena })

/** Suma a alguien al estudio como lo haría esa persona: con el enlace de la invitación. */
export async function sumar(titular: Page, browser: Browser, servidor: Servidor, cuenta: typeof CUENTA) {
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

interface CasoGuardado { id: string; version: number; resultados?: { etapa: string; resultado: unknown }[] | Record<string, unknown> }

/**
 * Un recorrido: hace los pasos en la pantalla y junta lo que va al registro. Un campo que ya tiene el valor no se
 * vuelve a escribir y se cuenta como heredado; un dato que el caso ya conocía y hubo que escribir otra vez, también
 * se anota, porque es lo que la etapa 1 quiere evitar.
 */
export class Recorrido {
  private cargados = 0
  private heredados = 0
  private vueltos: string[] = []
  private sabidos = new Set<string>()
  private comparaciones: { dato: string; esperado: string; obtenido: string }[] = []
  private reabierto = 'no corresponde'
  private constancias = 'no corresponde'
  nota = ''

  constructor(public page: Page, private browser: Browser, readonly datos: CasoPiloto, readonly nombre: string) {}

  async escribir(campo: Locator, valor: string, dato?: string) {
    await expect(campo).toBeEditable()
    const lista = await campo.evaluate((e) => e.tagName === 'SELECT')
    if (await campo.inputValue() === valor) this.heredados += 1
    else {
      await (lista ? campo.selectOption(valor) : campo.fill(valor))
      this.cargados += 1
      if (dato && this.sabidos.has(dato)) this.vueltos.push(dato)
    }
    if (dato) this.sabidos.add(dato)
  }
  campo(etiqueta: RegExp | string, valor: string, dato?: string) {
    return this.escribir(this.page.getByRole('main').getByLabel(etiqueta), valor, dato)
  }
  continuar = () => this.page.getByRole('main').getByRole('button', { name: 'Continuar' }).click()

  /** Toca el botón y devuelve la respuesta de la API, ya con estado 200. */
  async calcular<T = Record<string, unknown>>(boton: string, ruta: string, cuantas = 1) {
    const esperando = Array.from({ length: cuantas }, (_, i) => {
      let vistas = 0
      return this.page.waitForResponse((r) => r.url() === `${API}/v1/${ruta}` && r.request().method() === 'POST' && vistas++ === i)
    })
    await this.page.getByRole('main').getByRole('button', { name: boton, exact: true }).click()
    const respuestas = await Promise.all(esperando)
    for (const r of respuestas) expect(r.status(), await r.text()).toBe(200)
    return Promise.all(respuestas.map((r) => r.json())) as Promise<T[]>
  }

  comparar(dato: string, deberia: string, obtenido: unknown) {
    this.comparaciones.push({ dato, esperado: deberia, obtenido: String(obtenido) })
    expect.soft(String(obtenido), `${this.datos.id} · ${dato}`).toBe(deberia)
  }

  /** El wizard hasta la revisión: datos, servicios por planilla y promedio o remuneraciones. */
  async cargar(d = this.datos, antesDeSeguir?: { datos?: () => Promise<void>; regimen?: () => Promise<void>; servicios?: () => Promise<void> }) {
    const { page } = this
    if (d.prestacion) await this.campo(/^Prestación/, d.prestacion)
    await this.campo(/^Período de alta/, d.alta, 'alta')
    await this.campo(/^Fecha de cese/, d.cese, 'cese')
    await this.campo(/^Sexo a efectos/, d.sexo, 'sexo')
    await this.campo(/^Fecha de nacimiento/, d.nacimiento, 'nacimiento')
    if (d.hijos) {
      await page.getByText('Tareas de cuidado (hijos)').click()
      await this.campo(/^Hijos nacidos con vida/, String(d.hijos))
    }
    await antesDeSeguir?.datos?.()
    await this.continuar()
    if (antesDeSeguir?.regimen) {
      await antesDeSeguir.regimen()
      await this.continuar()
    }
    await this.planilla('servicios', ['desde;hasta;tipo;con_aportes;regimen_diferencial',
      ...d.servicios.map((s) => [s.desde, s.hasta, 'dependencia', 'sí', s.regimen_diferencial ?? ''].join(';'))])
    await expect(page.getByRole('group', { name: `Servicio ${d.servicios.length}`, exact: true })).toBeVisible()
    await antesDeSeguir?.servicios?.()
    await this.continuar()
    if (d.promedio) {
      await page.getByLabel('Simular con promedio ya actualizado').check()
      await this.campo(/^Promedio actualizado/, d.promedio)
    } else if (d.remuneraciones) {
      const renglones = d.remuneraciones.flatMap(meses)
      await this.planilla('remuneraciones', ['periodo;monto', ...renglones])
      await expect(page.getByRole('form', { name: 'Remuneraciones' }).getByText(`${renglones.length} remuneraciones`, { exact: true })).toBeVisible()
    }
    await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  }
  private async planilla(que: 'servicios' | 'remuneraciones', renglones: string[]) {
    await (await archivoDePlanilla(this.page, que)).setInputFiles({ name: `${que}.csv`, mimeType: 'text/csv', buffer: Buffer.from(renglones.join('\n')) })
    this.cargados += 1
  }

  /** Navega por el menú, como una persona: el caso sigue en memoria. */
  async ir(pantalla: string, page = this.page) {
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: pantalla, exact: true }).click()
    await page.locator('html:not([data-nav-direction])').waitFor()
  }

  async guardar() {
    const { page } = this
    await page.getByRole('button', { name: /^Guardar( caso)?$/ }).first().click()
    const dialogo = page.getByRole('dialog', { name: 'Guardar el caso' })
    if (await dialogo.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
      await dialogo.getByLabel('Nombre del caso').fill(this.nombre)
      await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click()
    }
    await expect(page.getByText(`Caso guardado: ${this.nombre}`).first()).toBeVisible()
  }

  async guardado(page = this.page) {
    const { casos } = await pedir<{ casos: { id: string; nombre: string }[] }>(page, '/v1/casos?limite=100')
    const encontrado = casos.find((c) => c.nombre === this.nombre)
    if (!encontrado) throw new Error(`«${this.nombre}» no está en la lista de casos.`)
    return pedir<CasoGuardado>(page, `/v1/casos/${encontrado.id}`)
  }

  /** Otro navegador, sin nada de la primera sesión: ingresa, abre el caso desde la lista y devuelve la página. */
  async otraSesion() {
    const contexto = await this.browser.newContext({ baseURL: new URL(this.page.url()).origin, reducedMotion: 'reduce' })
    const page = await contexto.newPage()
    await ingresar(page)
    await page.getByRole('button', { name: `Abrir ${this.nombre}`, exact: true }).click()
    await page.waitForURL((url) => url.pathname !== '/casos')
    await page.locator('html:not([data-nav-direction])').waitFor()
    return page
  }

  /** Lo que exige el plan: en otra sesión, el caso muestra los mismos importes y cada constancia da idéntico. */
  async reabrir(controles: { pantalla: string; importes: string[] }[]) {
    const antes = await this.guardado()
    const page = await this.otraSesion()
    for (const { pantalla, importes } of controles) {
      await this.ir(pantalla, page)
      for (const importe of importes) await expect(page.getByRole('main')).toContainText(importe)
    }
    const despues = await this.guardado(page)
    expect(despues.version, 'Abrir el caso no tiene que crear una versión').toBe(antes.version)
    expect(despues.resultados).toEqual(antes.resultados)
    this.reabierto = `mismos importes, versión ${despues.version}`

    const { constancias } = await pedir<{ constancias: { id: string }[] }>(page, `/v1/casos/${antes.id}/constancias`)
    const identicas = await Promise.all(constancias.map(({ id }) =>
      pedir<{ identica: boolean }>(page, `/v1/casos/${antes.id}/constancias/${id}/reproduccion`, { method: 'POST' })))
    expect(identicas.every((r) => r.identica)).toBe(true)
    expect(constancias.length).toBeGreaterThan(0)
    this.constancias = `${identicas.length} de ${constancias.length} idénticas`
    await page.context().close()
  }

  async anotar(info: TestInfo) {
    const salud = await fetch(`${API}/v1/salud`).then((r) => r.json() as Promise<Record<string, string>>)
    const fila: Fila = {
      id: this.datos.id, grupo: this.datos.grupo, recorrido: this.datos.titulo, entorno: 'Prueba local',
      motor: salud.version_motor, datos: salud.version_datos, huella: salud.huella_datos.replace('sha256:', '').slice(0, 12),
      esperado: this.comparaciones.map((c) => `${c.dato} ${c.esperado}`).join(' · '),
      obtenido: this.comparaciones.map((c) => `${c.dato} ${c.obtenido}`).join(' · '),
      coincide: this.comparaciones.length === 0 ? 'no corresponde'
        : `${this.comparaciones.filter((c) => c.esperado === c.obtenido).length} de ${this.comparaciones.length}`,
      reabierto: this.reabierto, constancias: this.constancias,
      cargados: this.cargados, heredados: this.heredados,
      vueltosACargar: this.vueltos.length ? this.vueltos.join(', ') : 'ninguno', nota: this.nota,
    }
    await info.attach(ADJUNTO, { body: JSON.stringify(fila), contentType: 'application/json' })
  }
}

export const test = base.extend<{ recorrido: (id: string) => Promise<Recorrido> }, { servidor: Servidor }>({
  servidor: [async ({ browser }, usar) => {
    const servidor = await Servidor.nuevo()
    // La cuenta se crea como la crea una persona. El correo no sale: el entorno de prueba lo escribe en la consola.
    const page = await browser.newPage()
    await page.goto('http://localhost:5179/crear-cuenta')
    await page.getByLabel('Nombre y apellido').fill(CUENTA.nombre)
    await page.getByLabel('Correo').fill(CUENTA.correo)
    await page.getByLabel('Contraseña', { exact: true }).fill(CUENTA.contrasena)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Crear la cuenta', exact: true }).click()
    await page.goto(await servidor.enlace('/verificar'))
    await page.waitForURL((url) => url.pathname !== '/verificar')
    await page.close()
    await usar(servidor)
    await servidor.terminar()
  }, { scope: 'worker', auto: true, timeout: 120_000 }],
  recorrido: async ({ page, browser }, usar, info) => {
    const errores: string[] = []
    page.on('pageerror', (error) => errores.push(error.message))
    let abierto: Recorrido | undefined
    await usar(async (id) => {
      const datos = caso(id)
      abierto = new Recorrido(page, browser, datos, `Piloto ${id} ficticio`)
      return abierto
    })
    await abierto?.anotar(info)
    expect(errores, 'Errores de la página').toEqual([])
  },
})
export { expect }
