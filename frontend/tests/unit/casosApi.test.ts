import { describe, expect, it } from 'vitest'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import sesionEjemplo from '../../../contracts/ejemplos/sesion.json'
import { createApiRepositorio } from '../../src/lib/casos/api'
import { separar, unir } from '../../src/lib/casos/resultados'
import { CasosError, type CaseSnapshot } from '../../src/lib/casos/types'

const BASE = 'http://localhost:8000'
const responsable = { id: 'usr_4f8k2m9q', nombre: 'Laura Ficticia' }
const legal = { version_datos: '2026-12', meses: [] }

/** Un caso con todo lo que la pantalla guarda: carga, haber con comparación y movilidad. */
function snapshot(): CaseSnapshot {
  return {
    fields: {
      'carga.paso': 3,
      'carga.solicitud': haberRequest.value,
      'haber.calculo': {
        result: haberResult.value,
        criterion: 'oficial',
        comparison: { criterion: 'judicial_isbic', result: { ...haberResult.value, haber_inicial: '1300000.00' } },
      },
      'movilidad.borrador': { haber: '1000.00' },
      'movilidad.resultado': { legal },
      'movilidad.solicitud': { haber: '1000.00', periodo_base: '2026-10' },
    },
    stages: {
      carga: { at: '2026-12-03T10:00:00.000Z', path: '/caso' },
      haber: { at: '2026-12-03T10:00:00.000Z', path: '/haber-inicial', versionDatos: '2026-12' },
      movilidad: { at: '2026-12-03T10:05:00.000Z', path: '/movilidad', versionDatos: '2026-12' },
    },
  }
}

type Pedido = { metodo: string; ruta: string; headers: Record<string, string>; cuerpo: unknown; credentials?: RequestCredentials }

/** Servidor falso con las reglas del contrato que usa el adaptador: csrf, If-Match y versión que sube. */
function servidor() {
  const pedidos: Pedido[] = []
  let csrf = 'csrf-uno'
  let rechazarCsrfUnaVez = false
  const casos = new Map<string, { version: number; borrador: unknown; resultados: Record<string, Record<string, unknown>> }>()

  const json = (estado: number, cuerpo: unknown, headers: Record<string, string> = {}) =>
    new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json', ...headers } })
  const error = (estado: number, codigo: string, mensaje: string, headers?: Record<string, string>) => json(estado, { codigo, mensaje }, headers)

  function caso(id: string) {
    const guardado = casos.get(id)!
    const resultados = Object.fromEntries(Object.entries(guardado.resultados).map(([etapa, r]) => [etapa, {
      ...r, calculado: '2026-12-03T10:00:00-03:00', desactualizado: false, guardado_por: responsable,
    }]))
    return {
      id, nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', responsable,
      estado: Object.keys(resultados).length ? 'calculado' : 'borrador', archivado: false,
      etapas: Object.keys(resultados), version: guardado.version,
      creado: '2026-12-03T10:00:00-03:00', modificado: '2026-12-03T10:00:00-03:00',
      borrador: guardado.borrador, resultados,
    }
  }

  const fetcher = async (url: RequestInfo | URL, init: RequestInit = {}) => {
    const ruta = String(url).replace(BASE, '')
    const metodo = init.method ?? 'GET'
    const headers = init.headers as Record<string, string>
    const cuerpo = init.body ? JSON.parse(String(init.body)) : undefined
    pedidos.push({ metodo, ruta, headers, cuerpo, credentials: init.credentials })

    if (ruta === '/v1/sesion' && metodo === 'POST') return json(200, { ...sesionEjemplo.value, csrf })
    if (ruta === '/v1/sesion' && metodo === 'GET') return json(200, { ...sesionEjemplo.value, csrf })
    if (metodo !== 'GET' && headers['X-CSRF-Token'] !== csrf) return error(403, 'CSRF_INVALIDO', 'La sesión cambió en otra pestaña. Volvé a intentar.')
    if (rechazarCsrfUnaVez) {
      rechazarCsrfUnaVez = false
      csrf = 'csrf-dos'
      return error(403, 'CSRF_INVALIDO', 'La sesión cambió en otra pestaña. Volvé a intentar.')
    }
    if (ruta === '/v1/casos' && metodo === 'POST') {
      casos.set('caso_nuevo01', { version: 1, borrador: (cuerpo as { borrador: unknown }).borrador ?? null, resultados: {} })
      return json(201, caso('caso_nuevo01'))
    }
    const enCaso = /^\/v1\/casos\/(\w+)(?:\/resultados\/(\w+))?$/.exec(ruta)
    if (enCaso) {
      const [, id, etapa] = enCaso
      const guardado = casos.get(id)
      if (!guardado) return error(404, 'NO_ENCONTRADO', 'No encontramos ese caso.')
      if (metodo === 'GET') return json(200, caso(id))
      const pedida = headers['If-Match']
      if (metodo === 'PATCH' && !pedida) return error(428, 'PRECONDICION_REQUERIDA', 'Falta If-Match.')
      if (pedida && pedida !== `"${guardado.version}"`) return error(409, 'CONFLICTO', 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.')
      guardado.version += 1
      if (metodo === 'PATCH') guardado.borrador = (cuerpo as { borrador: unknown }).borrador
      if (metodo === 'PUT') guardado.resultados[etapa] = cuerpo as Record<string, unknown>
      if (metodo === 'DELETE') delete guardado.resultados[etapa]
      return json(200, caso(id))
    }
    return error(404, 'SIN_DATOS', 'No existe el recurso pedido.')
  }

  return {
    pedidos,
    fetcher: fetcher as typeof fetch,
    otraPestanaIngreso() {
      rechazarCsrfUnaVez = true
    },
    escrituras: () => pedidos.filter((p) => p.metodo !== 'GET').map((p) => `${p.metodo} ${p.ruta} ${p.headers['If-Match'] ?? ''}`.trim()),
  }
}

describe('Reparto del caso entre borrador y resultados', () => {
  it('saca las respuestas del borrador y las vuelve a poner al abrirlo', () => {
    const original = snapshot()
    const { borrador, resultados } = separar(original)

    expect(Object.keys(resultados).sort()).toEqual(['comparacion', 'haber_inicial', 'movilidad'])
    expect(resultados.haber_inicial).toEqual({ solicitud: haberRequest.value, resultado: haberResult.value, version_datos: haberResult.value.version_datos })
    expect(resultados.comparacion?.solicitud).toMatchObject({ criterio_actualizacion: 'judicial_isbic' })
    expect(resultados.movilidad).toEqual({ solicitud: { haber: '1000.00', periodo_base: '2026-10' }, resultado: { legal }, version_datos: '2026-12' })
    // En el borrador queda lo cargado, no los resultados.
    expect(JSON.stringify(borrador)).not.toContain('haber_inicial":"')
    expect(borrador.fields['movilidad.borrador']).toEqual({ haber: '1000.00' })
    expect(borrador.fields['movilidad.solicitud']).toBeUndefined()

    expect(unir(JSON.parse(JSON.stringify(borrador)), resultados)).toEqual(original)
  })

  it('un resultado que ya no está en el servidor no deja la marca en el caso', () => {
    const { borrador, resultados } = separar(snapshot())
    delete resultados.movilidad

    const unido = unir(borrador, resultados)

    expect(unido.fields['movilidad.resultado']).toBeUndefined()
    expect(unido.fields['haber.calculo']).toMatchObject({ result: haberResult.value })
  })
})

describe('Repositorio contra el backend', () => {
  it('manda la cookie siempre y el csrf de la sesión en cada escritura', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)

    const sesion = await repo.sesion.ingresar(' laura@ejemplo.test ', 'contrasena-ficticia-2026')
    await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: { fields: {}, stages: {} } })

    expect(sesion).not.toHaveProperty('csrf')
    expect(fake.pedidos.every((p) => p.credentials === 'include')).toBe(true)
    expect(fake.pedidos[0].cuerpo).toEqual({ correo: 'laura@ejemplo.test', contrasena: 'contrasena-ficticia-2026' })
    expect(fake.pedidos[1].headers['X-CSRF-Token']).toBe('csrf-uno')
  })

  it('si otra pestaña volvió a ingresar, renueva el csrf y reintenta una vez sin perder nada', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')
    fake.otraPestanaIngreso()

    const caso = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: { fields: {}, stages: {} } })

    expect(caso.id).toBe('caso_nuevo01')
    expect(fake.pedidos.map((p) => `${p.metodo} ${p.ruta}`)).toEqual(['POST /v1/sesion', 'POST /v1/casos', 'GET /v1/sesion', 'POST /v1/casos'])
    expect(fake.pedidos[3].headers['X-CSRF-Token']).toBe('csrf-dos')
  })

  it('crea el caso con el borrador y guarda cada resultado encadenando If-Match', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')

    const caso = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })

    expect(fake.escrituras()).toEqual([
      'POST /v1/sesion', 'POST /v1/casos',
      'PUT /v1/casos/caso_nuevo01/resultados/haber_inicial "1"',
      'PUT /v1/casos/caso_nuevo01/resultados/comparacion "2"',
      'PUT /v1/casos/caso_nuevo01/resultados/movilidad "3"',
    ])
    expect(caso.version).toBe(4)
    expect(caso.estado).toBe('calculado')
    expect(caso.versiones).toEqual(['2026-12'])
    expect(caso.snapshot).toEqual(snapshot())
  })

  it('al guardar solo envía lo que cambió y quita lo que ya no está', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')
    const creado = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })
    const antes = fake.pedidos.length

    const igual = await repo.casos.guardar(creado.id, { snapshot: snapshot(), version: creado.version })
    const sinMovilidad = snapshot()
    delete sinMovilidad.fields['movilidad.resultado']
    const despues = await repo.casos.guardar(creado.id, { snapshot: sinMovilidad, version: igual.version })

    expect(fake.escrituras().slice(antes)).toEqual([
      'PATCH /v1/casos/caso_nuevo01 "4"',
      'PATCH /v1/casos/caso_nuevo01 "5"',
      'DELETE /v1/casos/caso_nuevo01/resultados/movilidad "6"',
    ])
    expect(despues.version).toBe(7)
    expect(despues.snapshot.fields['movilidad.resultado']).toBeUndefined()
  })

  it('traduce los errores del contrato, la espera de 429 y la falta de conexión', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')
    const creado = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: { fields: {}, stages: {} } })

    const conflicto = await repo.casos.guardar(creado.id, { snapshot: { fields: {}, stages: {} }, version: 99 }).catch((e: unknown) => e)
    expect(conflicto).toBeInstanceOf(CasosError)
    expect(conflicto).toMatchObject({ codigo: 'CONFLICTO', message: 'Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar.' })

    const limitado = createApiRepositorio(BASE, (async () => new Response(JSON.stringify({ codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Esperá.' }), { status: 429, headers: { 'Retry-After': '42' } })) as typeof fetch)
    await expect(limitado.sesion.ingresar('a@b.test', 'x')).rejects.toMatchObject({ codigo: 'DEMASIADOS_INTENTOS', reintentarEn: 42 })

    const caido = createApiRepositorio(BASE, (async () => { throw new TypeError('Failed to fetch') }) as typeof fetch)
    await expect(caido.casos.listar()).rejects.toMatchObject({ codigo: 'SIN_CONEXION' })
  })

  it('la sesión del arranque que llega tarde no pisa el csrf de una verificación', async () => {
    let soltar = () => {}
    const usados: string[] = []
    const repo = createApiRepositorio(BASE, (async (url: RequestInfo | URL, init: RequestInit = {}) => {
      const ruta = String(url).replace(BASE, '')
      const sesion = (csrf: string) => new Response(JSON.stringify({ ...sesionEjemplo.value, csrf }), { status: 200 })
      if (ruta === '/v1/sesion') return new Promise<Response>((resolve) => { soltar = () => resolve(sesion('csrf-anterior')) })
      if (ruta === '/v1/cuentas/verificacion/confirmacion') return sesion('csrf-nuevo')
      usados.push((init.headers as Record<string, string>)['X-CSRF-Token'])
      return new Response(JSON.stringify({ id: 'usr_4f8k2m9q', nombre: 'Laura', correo: 'laura@ejemplo.test' }), { status: 200 })
    }) as typeof fetch)

    const arranque = repo.sesion.actual()
    await repo.sesion.verificar('token-ficticio-de-veinte')
    soltar()
    await arranque
    await repo.cuenta.modificar('Laura')

    expect(usados).toEqual(['csrf-nuevo'])
  })

  it('sin cookie, la sesión actual es nula; la lista recorre todas las páginas', async () => {
    const paginas: Record<string, unknown> = {
      '/v1/casos?limite=100': { casos: [{ id: 'caso_aaaaaa', nombre: 'A', tramite: 'pension', responsable, estado: 'borrador', archivado: false, etapas: [], version: 1, creado: 'x', modificado: '2026-12-03T10:00:00-03:00' }], siguiente: 'c2' },
      '/v1/casos?limite=100&cursor=c2': { casos: [{ id: 'caso_bbbbbb', nombre: 'B', tramite: 'movilidad', responsable, estado: 'desactualizado', archivado: false, etapas: ['movilidad'], version: 3, creado: 'x', modificado: '2026-12-02T10:00:00-03:00' }], siguiente: null },
    }
    const repo = createApiRepositorio(BASE, (async (url: RequestInfo | URL) => {
      const ruta = String(url).replace(BASE, '')
      if (ruta === '/v1/sesion') return new Response(JSON.stringify({ codigo: 'SIN_SESION', mensaje: 'Ingresá.' }), { status: 401 })
      return new Response(JSON.stringify(paginas[ruta]), { status: 200 })
    }) as typeof fetch)

    expect(await repo.sesion.actual()).toBeNull()
    const casos = await repo.casos.listar()
    expect(casos.map((c) => [c.id, c.estado])).toEqual([['caso_aaaaaa', 'borrador'], ['caso_bbbbbb', 'desactualizado']])
    expect(casos[1].snapshot.stages.movilidad?.path).toBe('/movilidad')
  })
})
