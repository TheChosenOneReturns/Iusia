import { afterEach, describe, expect, it, vi } from 'vitest'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import clienteEjemplo from '../../../contracts/ejemplos/cliente.json'
import clientesEjemplo from '../../../contracts/ejemplos/clientes.json'
import sesionEjemplo from '../../../contracts/ejemplos/sesion.json'
import sesionGoogle from '../../../contracts/ejemplos/sesion-google.json'
import reproduccionEjemplo from '../../../contracts/ejemplos/reproduccion.json'
import diferenciasEjemplo from '../../../contracts/ejemplos/diferencias-constancias.json'
import { createApiRepositorio, navegador } from '../../src/lib/casos/api'
import { avisarALaPestana } from '../../src/lib/casos/google'
import { conRespuesta, corridas, firma, selloVigente, separar, unir } from '../../src/lib/casos/resultados'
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
        request: haberRequest.value,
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

/** La respuesta que el servidor falso da al sellar cada solicitud: la misma que calculó la pantalla. */
function respuestaDe(calculo: string, solicitud: Record<string, unknown>): unknown {
  if (calculo === 'movilidad') return legal
  if (solicitud.criterio_actualizacion === 'judicial_isbic') return { ...haberResult.value, haber_inicial: '1300000.00' }
  return haberResult.value
}

/**
 * Servidor falso con las reglas del contrato que usa el adaptador: csrf, If-Match y versión que sube. Sella como el
 * de T-59: emitir una constancia no cambia la versión del caso, y el caso devuelve cada constancia citada.
 */
function servidor({ sellar = respuestaDe as (calculo: string, solicitud: Record<string, unknown>) => unknown, sinDatos = false } = {}) {
  const pedidos: Pedido[] = []
  let emitidas = 0
  let csrf = 'csrf-uno'
  let rechazarCsrfUnaVez = false
  const casos = new Map<string, { version: number; borrador: unknown; cliente?: { id: string; nombre: string } | null; resultados: Record<string, Record<string, unknown>> }>()

  const json = (estado: number, cuerpo: unknown, headers: Record<string, string> = {}) =>
    new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json', ...headers } })
  const error = (estado: number, codigo: string, mensaje: string, headers?: Record<string, string>) => json(estado, { codigo, mensaje }, headers)

  const citada = (cid: string) => ({
    id: cid, codigo_verificacion: `${cid.slice(4).toUpperCase()}-CONTROL1`, verificacion_url: `https://iusia.test/verificacion/${cid}`,
    calculo: 'haber_inicial', creada: '2026-12-03T10:00:00-03:00',
  })

  function caso(id: string) {
    const guardado = casos.get(id)!
    const resultados = Object.fromEntries(Object.entries(guardado.resultados).map(([etapa, { constancias, ...r }]) => [etapa, {
      ...r, calculado: '2026-12-03T10:00:00-03:00', desactualizado: false, guardado_por: responsable,
      ...(Array.isArray(constancias) ? { constancias: constancias.map((cid: string) => citada(cid)) } : {}),
    }]))
    return {
      id, nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', cliente: guardado.cliente ?? null, responsable,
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
    if (ruta.startsWith('/v1/clientes?') && metodo === 'GET') {
      const segunda = ruta.includes('cursor=')
      return json(200, { clientes: segunda ? [clienteEjemplo.value] : clientesEjemplo.value.clientes, siguiente: segunda ? null : 'cursor+1' })
    }
    if (/^\/v1\/clientes/.test(ruta)) return metodo === 'DELETE' ? json(204, undefined) : json(metodo === 'POST' ? 201 : 200, clienteEjemplo.value)
    if (ruta === '/v1/casos' && metodo === 'POST') {
      const pedido = (cuerpo as { cliente_id?: string }).cliente_id
      if (pedido === 'cliente_borrado') return error(422, 'SOLICITUD_INVALIDA', 'No encontramos ese cliente en el estudio.')
      casos.set('caso_nuevo01', { version: 1, borrador: (cuerpo as { borrador: unknown }).borrador ?? null, cliente: pedido ? { id: pedido, nombre: 'Pérez Ficticio, Juan' } : null, resultados: {} })
      return json(201, caso('caso_nuevo01'))
    }
    const constancia = /^\/v1\/casos\/(\w+)\/constancias$/.exec(ruta)
    if (constancia && metodo === 'POST') {
      if (sinDatos) return error(404, 'SIN_DATOS', 'Faltan las tablas de ese período.')
      const { calculo, solicitud } = cuerpo as { calculo: string; solicitud: Record<string, unknown> }
      emitidas += 1
      return json(201, { ...citada(`cst_sellada${String(emitidas).padStart(4, '0')}`), calculo, solicitud, resultado: sellar(calculo, solicitud) })
    }
    if (/^\/v1\/casos\/\w+\/constancias\/\w+\/reproduccion$/.test(ruta) && metodo === 'POST') return json(200, reproduccionEjemplo.value)
    if (/^\/v1\/casos\/\w+\/constancias\/\w+\/diferencias\/\w+$/.test(ruta) && metodo === 'GET') return json(200, diferenciasEjemplo.value)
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
      if (metodo === 'PATCH' && 'borrador' in (cuerpo as object)) guardado.borrador = (cuerpo as { borrador: unknown }).borrador
      if (metodo === 'PATCH' && 'cliente_id' in (cuerpo as object)) {
        const nuevo = (cuerpo as { cliente_id: string | null }).cliente_id
        guardado.cliente = nuevo ? { id: nuevo, nombre: 'Pérez Ficticio, Juan' } : null
      }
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

  it('un haber calculado fuera de la carga (el caso de ejemplo) guarda la solicitud que lo produjo', () => {
    const rapido = snapshot()
    delete rapido.fields['carga.solicitud']

    const { resultados } = separar(rapido)

    expect(resultados.haber_inicial?.solicitud).toEqual(haberRequest.value)
    expect(resultados.comparacion?.solicitud).toEqual({ ...haberRequest.value, criterio_actualizacion: 'judicial_isbic' })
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
      'POST /v1/casos/caso_nuevo01/constancias',
      'PUT /v1/casos/caso_nuevo01/resultados/haber_inicial "1"',
      'POST /v1/casos/caso_nuevo01/constancias',
      'PUT /v1/casos/caso_nuevo01/resultados/comparacion "2"',
      'POST /v1/casos/caso_nuevo01/constancias',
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

describe('Reproducir y comparar constancias (T-61)', () => {
  it('reproduce con POST y el token CSRF, y compara con GET', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')

    const reproduccion = await repo.constancias.reproducir('caso_7f3a9c2e41', 'cst_k3v9q2m8zt4a')
    const diferencias = await repo.constancias.comparar('caso_7f3a9c2e41', 'cst_q7m2x9k4p1rd', 'cst_w8n3c5j6t2hv')

    expect(reproduccion.identica).toBe(true)
    expect(diferencias.respuesta.total?.diferencia).toBe('246931.57')
    const [reproducir, comparar] = fake.pedidos.slice(-2)
    expect(reproducir).toMatchObject({ metodo: 'POST', ruta: '/v1/casos/caso_7f3a9c2e41/constancias/cst_k3v9q2m8zt4a/reproduccion', credentials: 'include' })
    expect(reproducir.headers['X-CSRF-Token']).toBe('csrf-uno')
    expect(comparar).toMatchObject({ metodo: 'GET', ruta: '/v1/casos/caso_7f3a9c2e41/constancias/cst_q7m2x9k4p1rd/diferencias/cst_w8n3c5j6t2hv' })
  })
})

describe('Constancias al guardar (T-58)', () => {
  it('sella cada corrida y el resultado guardado cita sus constancias', async () => {
    const fake = servidor()
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')

    const caso = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })

    const emitidas = fake.pedidos.filter((p) => p.ruta.endsWith('/constancias'))
    expect(emitidas.map((p) => p.cuerpo)).toEqual([
      { calculo: 'haber_inicial', solicitud: haberRequest.value },
      { calculo: 'haber_inicial', solicitud: { ...haberRequest.value, criterio_actualizacion: 'judicial_isbic' } },
      { calculo: 'movilidad', solicitud: { haber: '1000.00', periodo_base: '2026-10' } },
    ])
    const guardado = fake.pedidos.find((p) => p.ruta.endsWith('/resultados/haber_inicial'))
    expect(guardado?.cuerpo).toMatchObject({ resultado: haberResult.value, constancias: ['cst_sellada0001'] })
    expect(caso.sellos?.haber_inicial?.constancias.map((c) => c.codigo_verificacion)).toEqual(['SELLADA0001-CONTROL1'])
    // El código vale mientras el resultado en memoria sea el sellado.
    const actuales = separar(snapshot()).resultados
    expect(selloVigente(caso.sellos, 'haber_inicial', actuales.haber_inicial)).toBeDefined()
    expect(selloVigente(caso.sellos, 'haber_inicial', { ...actuales.haber_inicial!, version_datos: '2027-01' })).toBeUndefined()
  })

  it('guarda lo que calculó el servidor, aunque difiera de lo que tenía la pantalla', async () => {
    const actualizado = { ...haberResult.value, haber_inicial: '1260000.00' }
    const fake = servidor({ sellar: (calculo, solicitud) => calculo === 'haber_inicial' && !solicitud.criterio_actualizacion?.toString().includes('judicial') ? actualizado : respuestaDe(calculo, solicitud) })
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')

    const caso = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })

    const guardado = fake.pedidos.find((p) => p.ruta.endsWith('/resultados/haber_inicial'))
    expect((guardado?.cuerpo as { resultado: { haber_inicial: string } }).resultado.haber_inicial).toBe('1260000.00')
    // La pantalla tiene otro número: el expediente no le imprime el código de esa constancia.
    expect(selloVigente(caso.sellos, 'haber_inicial', separar(snapshot()).resultados.haber_inicial)).toBeUndefined()
  })

  it('si el servidor ya no puede calcular, la etapa se guarda sin constancia', async () => {
    const fake = servidor({ sinDatos: true })
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'x')

    const caso = await repo.casos.crear({ nombre: 'Pérez Ficticio, Juan', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })

    const guardado = fake.pedidos.find((p) => p.ruta.endsWith('/resultados/haber_inicial'))
    expect(guardado?.cuerpo).not.toHaveProperty('constancias')
    expect(caso.sellos).toEqual({})
    expect(caso.snapshot).toEqual(snapshot())
  })

  it('la movilidad sella el escenario legal sin tramos y el de la sentencia con ellos', () => {
    const tramo = { formula: 'badaro', desde: '2002-01', hasta: '2006-12' }
    const entrada = {
      solicitud: { haber: '1000.00', periodo_base: '2001-12', periodo_hasta: '2007-01', tramos_sentencia: [tramo], treinta_anios_efectivos: false },
      resultado: { legal: { version_datos: '2026-12' }, judicial: { version_datos: '2026-12' } },
      version_datos: '2026-12',
    }

    const lista = corridas('movilidad', entrada)

    expect(lista).toEqual([
      { calculo: 'movilidad', solicitud: { haber: '1000.00', periodo_base: '2001-12', periodo_hasta: '2007-01' }, camino: 'legal' },
      { calculo: 'movilidad', solicitud: { haber: '1000.00', periodo_base: '2001-12', periodo_hasta: '2007-01', tramos_sentencia: [tramo] }, camino: 'judicial' },
    ])
    const sellada = conRespuesta('movilidad', entrada, 'judicial', { version_datos: '2027-01', haber_final: '2423.45' })
    expect(sellada.resultado).toEqual({ legal: { version_datos: '2026-12' }, judicial: { version_datos: '2027-01', haber_final: '2423.45' } })
    expect(sellada.version_datos).toBe('2026-12')
    expect(firma(sellada)).not.toBe(firma(entrada))
  })

  it('con 30 años efectivos el pedido de movilidad lo lleva, como lo manda la pantalla', () => {
    const lista = corridas('movilidad', {
      solicitud: { haber: '1000.00', periodo_base: '2026-10', tramos_sentencia: [], treinta_anios_efectivos: true },
      resultado: { legal: { version_datos: '2026-12' } },
      version_datos: '2026-12',
    })

    expect(lista).toEqual([{ calculo: 'movilidad', solicitud: { haber: '1000.00', periodo_base: '2026-10', treinta_anios_efectivos: true }, camino: 'legal' }])
  })

  it('una comparación con error no tiene nada que sellar', () => {
    expect(corridas('comparacion', { solicitud: {}, resultado: { criterion: 'judicial_isbic', error: 'Sin datos' }, version_datos: '2026-12' })).toEqual([])
  })
})

describe('Ingreso con Google (T-88)', () => {
  afterEach(() => vi.restoreAllMocks())

  function servidorGoogle({ google = true } = {}) {
    const pedidos: Pedido[] = []
    const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
    const fetcher = async (url: RequestInfo | URL, init: RequestInit = {}) => {
      const ruta = String(url).replace(BASE, '')
      const metodo = init.method ?? 'GET'
      pedidos.push({ metodo, ruta, headers: init.headers as Record<string, string>, cuerpo: init.body ? JSON.parse(String(init.body)) : undefined })
      if (ruta === '/v1/cuentas/metodos') return json({ contrasena: true, google })
      if (ruta === '/v1/sesion') return json({ ...sesionGoogle.value, csrf: 'csrf-google' })
      if (ruta.startsWith('/v1/cuenta/')) return new Response(null, { status: 204 })
      return new Response(JSON.stringify({ codigo: 'SIN_DATOS', mensaje: 'No existe.' }), { status: 404 })
    }
    return { pedidos, fetcher: fetcher as typeof fetch }
  }

  it('pregunta una sola vez si el servidor tiene Google', async () => {
    const { pedidos, fetcher } = servidorGoogle({ google: false })
    const repo = createApiRepositorio(BASE, fetcher)

    expect(await repo.google.disponible()).toBe(false)
    expect(await repo.google.disponible()).toBe(false)
    expect(pedidos.map((p) => `${p.metodo} ${p.ruta}`)).toEqual(['GET /v1/cuentas/metodos'])
  })

  it('sin ventana, lleva el navegador al backend con `volver` y no usa fetch', () => {
    const { pedidos, fetcher } = servidorGoogle()
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => undefined)
    const repo = createApiRepositorio(BASE, fetcher)

    void repo.google.ingresar({ volver: '/casos/caso_123?etapa=movilidad' })

    expect(ir).toHaveBeenCalledWith(`${BASE}/v1/cuentas/google?volver=%2Fcasos%2Fcaso_123%3Fetapa%3Dmovilidad`)
    expect(pedidos).toEqual([])
  })

  it('con ventana, espera el aviso, relee la sesión y usa su csrf', async () => {
    const { pedidos, fetcher } = servidorGoogle()
    const abrir = vi.spyOn(navegador, 'abrir').mockReturnValue({} as Window)
    const repo = createApiRepositorio(BASE, fetcher)

    const ingreso = repo.google.ingresar({ volver: '/ingreso-google', correo: 'sofia@ejemplo.test', ventana: true })
    avisarALaPestana({ ok: true })
    const sesion = await ingreso

    expect(abrir).toHaveBeenCalledWith(`${BASE}/v1/cuentas/google?volver=%2Fingreso-google&correo=sofia%40ejemplo.test`)
    expect(sesion.metodos).toEqual(['google'])
    expect(sesion).not.toHaveProperty('csrf')
    await repo.cuenta.cambiarContrasena(null, 'contrasena-propia-2026')
    await repo.cuenta.darDeBaja({ correo: ' sofia@ejemplo.test ' })
    const escrituras = pedidos.filter((p) => p.metodo === 'POST')
    expect(escrituras.map((p) => [p.ruta, p.cuerpo, p.headers['X-CSRF-Token']])).toEqual([
      ['/v1/cuenta/contrasena', { nueva: 'contrasena-propia-2026' }, 'csrf-google'],
      ['/v1/cuenta/baja', { correo: 'sofia@ejemplo.test' }, 'csrf-google'],
    ])
  })

  it('con la ventana bloqueada o con un error de Google, lo dice', async () => {
    const { fetcher } = servidorGoogle()
    const repo = createApiRepositorio(BASE, fetcher)
    vi.spyOn(navegador, 'abrir').mockReturnValueOnce(null).mockReturnValueOnce({} as Window)

    await expect(repo.google.ingresar({ volver: '/ingreso-google', ventana: true })).rejects.toMatchObject({ codigo: 'VENTANA_BLOQUEADA' })

    const ingreso = repo.google.ingresar({ volver: '/ingreso-google', ventana: true })
    avisarALaPestana({ ok: false, codigo: 'GOOGLE_CANCELADO' })
    await expect(ingreso).rejects.toMatchObject({ codigo: 'GOOGLE_CANCELADO', message: expect.stringMatching(/Cancelaste/) })
  })

  it('cancelar deja de esperar la ventana', async () => {
    const { fetcher } = servidorGoogle()
    vi.spyOn(navegador, 'abrir').mockReturnValue({} as Window)
    const repo = createApiRepositorio(BASE, fetcher)
    const controlador = new AbortController()

    const ingreso = repo.google.ingresar({ volver: '/ingreso-google', ventana: true, cancelar: controlador.signal })
    controlador.abort()

    await expect(ingreso).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('con contraseña, cambiarla manda la actual y la baja manda la contraseña', async () => {
    const { pedidos, fetcher } = servidorGoogle()
    const repo = createApiRepositorio(BASE, fetcher)
    await repo.sesion.actual()

    await repo.cuenta.cambiarContrasena('contrasena-ficticia-2026', 'otra-contrasena-2027')
    await repo.cuenta.darDeBaja({ contrasena: 'otra-contrasena-2027' })

    expect(pedidos.filter((p) => p.metodo === 'POST').map((p) => p.cuerpo)).toEqual([
      { actual: 'contrasena-ficticia-2026', nueva: 'otra-contrasena-2027' },
      { contrasena: 'otra-contrasena-2027' },
    ])
  })
})

describe('Documento de una constancia (T-120)', () => {
  it('lo baja con la cookie de la sesión y lee el nombre y la huella', async () => {
    const pedidos: { url: string; init?: RequestInit }[] = []
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init })
      return new Response('%PDF-1.7', {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="iusia-K3V9.pdf"', 'X-Iusia-Huella': 'sha256:abc' },
      })
    })
    const repo = createApiRepositorio('https://api.test', fetcher as unknown as typeof fetch)

    const documento = await repo.constancias.documento('caso 1', 'cst_1', 'pdf')

    expect(pedidos[0].url).toBe('https://api.test/v1/casos/caso%201/constancias/cst_1/documento?formato=pdf')
    expect(pedidos[0].init?.credentials).toBe('include')
    expect([documento.nombre, documento.huella]).toEqual(['iusia-K3V9.pdf', 'sha256:abc'])
    const text = typeof documento.archivo.text === 'function'
      ? await documento.archivo.text()
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result ?? ''))
          reader.onerror = () => reject(reader.error)
          reader.readAsText(documento.archivo)
        })
    expect(text).toBe('%PDF-1.7')
  })

  it('un error del servidor llega con su mensaje', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ codigo: 'NO_ENCONTRADO', mensaje: 'No hay una constancia con ese id.' }), { status: 404 }))
    const repo = createApiRepositorio('https://api.test', fetcher as unknown as typeof fetch)

    await expect(repo.constancias.documento('caso', 'cst_x', 'xlsx')).rejects.toThrow('No hay una constancia con ese id.')
  })
})

describe('Descargar todo lo del estudio (T-233)', () => {
  const zip = () => new Response('PK-ficticio', {
    status: 200,
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="iusia-estudio-2026-12-22.zip"' },
  })

  it('manda la confirmación en el cuerpo con el código de la sesión, y nunca en la dirección', async () => {
    const pedidos: { url: string; init?: RequestInit }[] = []
    let csrf = 'csrf-viejo'
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init })
      const enviado = (init?.headers as Record<string, string> | undefined)?.['X-CSRF-Token']
      if (url.endsWith('/v1/sesion')) {
        csrf = 'csrf-nuevo'
        return new Response(JSON.stringify({ csrf }), { status: 200 })
      }
      if (enviado !== 'csrf-nuevo') return new Response(JSON.stringify({ codigo: 'CSRF_INVALIDO', mensaje: 'Volvé a intentar.' }), { status: 403 })
      return zip()
    })
    const repo = createApiRepositorio('https://api.test', fetcher as unknown as typeof fetch)

    const { archivo, nombre } = await repo.estudio.exportar({ contrasena: 'contrasena-ficticia-2026' })
    expect(nombre).toBe('iusia-estudio-2026-12-22.zip')
    expect(archivo.size).toBe('PK-ficticio'.length)
    // Con el código vencido lo renueva y repite una vez, con el mismo cuerpo.
    const descargas = pedidos.filter(({ url }) => url === 'https://api.test/v1/estudio/exportacion')
    expect(descargas.map(({ init }) => [init?.method, init?.body])).toEqual([
      ['POST', '{"contrasena":"contrasena-ficticia-2026"}'],
      ['POST', '{"contrasena":"contrasena-ficticia-2026"}'],
    ])
    expect(pedidos.every(({ url }) => !url.includes('contrasena'))).toBe(true)

    await repo.estudio.exportar({ correo: ' laura@ejemplo.test ' })
    expect(pedidos.at(-1)?.init?.body).toBe('{"correo":"laura@ejemplo.test"}')
  })

  it('si la descarga se corta, no entrega un archivo a medias', async () => {
    const fetcher = vi.fn(async () => {
      const respuesta = zip()
      vi.spyOn(respuesta, 'blob').mockRejectedValue(new TypeError('network error'))
      return respuesta
    })
    const repo = createApiRepositorio('https://api.test', fetcher as unknown as typeof fetch)
    await expect(repo.estudio.exportar({ contrasena: 'x' })).rejects.toThrow('La descarga se cortó antes de terminar. Volvé a intentar.')
  })
})

describe('Clientes contra el backend (T-201)', () => {
  const entrar = async (fake = servidor()) => {
    const repo = createApiRepositorio(BASE, fake.fetcher)
    await repo.sesion.ingresar('laura@ejemplo.test', 'contrasena-ficticia-2026')
    return { fake, repo }
  }

  it('recorre todas las páginas, y el CUIL nunca va en la dirección', async () => {
    const { fake, repo } = await entrar()
    const clientes = await repo.clientes.listar()
    expect(clientes).toHaveLength(clientesEjemplo.value.clientes.length + 1)
    await repo.clientes.crear({ nombre: 'Pérez Ficticio, Juan', cuil: '20000000001' })
    await repo.clientes.modificar('cliente_1', { cambios: { cuil: null }, version: 3 })
    await repo.clientes.borrar('cliente_1')

    expect(fake.pedidos.filter(({ ruta }) => ruta.startsWith('/v1/clientes')).map(({ ruta }) => ruta).slice(0, 2))
      .toEqual(['/v1/clientes?limite=100', '/v1/clientes?limite=100&cursor=cursor%2B1'])
    expect(fake.pedidos.some(({ ruta }) => ruta.includes('20000000001'))).toBe(false)
    expect(fake.escrituras().slice(1)).toEqual(['POST /v1/clientes', 'PATCH /v1/clientes/cliente_1 "3"', 'DELETE /v1/clientes/cliente_1'])
    expect(fake.pedidos.find(({ metodo }) => metodo === 'PATCH')?.cuerpo).toEqual({ cuil: null })
  })

  it('crea el caso a nombre del cliente y, si ya no está, lo guarda igual sin cliente', async () => {
    const { fake, repo } = await entrar()
    const nuevo = { nombre: 'Reajuste', tramite: 'jubilacion_ordinaria' as const, snapshot: { fields: { 'carga.paso': 1 }, stages: {} } }
    expect((await repo.casos.crear({ ...nuevo, clienteId: 'cliente_1' })).cliente?.id).toBe('cliente_1')

    const suelto = await repo.casos.crear({ ...nuevo, clienteId: 'cliente_borrado' })
    expect(suelto.cliente).toBeNull()
    expect(suelto.snapshot.fields['carga.paso']).toBe(1)
    expect(fake.pedidos.filter(({ ruta, metodo }) => ruta === '/v1/casos' && metodo === 'POST').map(({ cuerpo }) => (cuerpo as { cliente_id?: string }).cliente_id))
      .toEqual(['cliente_1', 'cliente_borrado', undefined])
  })

  it('cambiar el cliente manda solo ese dato, con la versión, y conserva los resultados', async () => {
    const { fake, repo } = await entrar()
    const caso = await repo.casos.crear({ nombre: 'Reajuste', tramite: 'jubilacion_ordinaria', snapshot: snapshot() })
    const vinculado = await repo.casos.modificarFicha(caso.id, { cliente_id: 'cliente_1', version: caso.version })

    const ultimo = fake.pedidos[fake.pedidos.length - 1]
    expect(ultimo).toMatchObject({ metodo: 'PATCH', cuerpo: { cliente_id: 'cliente_1' } })
    expect(ultimo.headers['If-Match']).toBe(`"${caso.version}"`)
    expect(vinculado).toMatchObject({ cliente: { id: 'cliente_1' }, version: caso.version + 1 })
    expect(vinculado.snapshot).toEqual(caso.snapshot)
    expect((await repo.casos.modificarFicha(caso.id, { cliente_id: null, version: vinculado.version })).cliente).toBeNull()
  })
})
