import type { components } from '../../api/schema'
import { borradorParaAutoguardar, conRespuesta, corridas, firma, separar, unir, etapasDe, type Etapa, type ResultadoEntrada, type SellosDelCaso } from './resultados'
import { CasosError, type Caso, type CasoResumen, type Confirmacion, type Constancia, type Repositorio, type Sesion } from './types'
import { estaVencidoEnPapelera } from './papelera'
import { esperarAviso, mensajeErrorGoogle } from './google'

/**
 * Repositorio contra el backend (contrato T-33 y T-35, guía `docs/guia-frontend-casos.md`):
 * - la cookie `iusia_sesion` es `HttpOnly`: viaja sola con `credentials: 'include'` y nunca se lee;
 * - el `csrf` de la `Sesion` vive solo en esta memoria y va en `X-CSRF-Token` en cada escritura. Si otra pestaña
 *   volvió a ingresar, la escritura recibe `CSRF_INVALIDO`: se renueva con `GET /v1/sesion` y se reintenta una vez;
 * - `PATCH` de un caso lleva `If-Match` con su versión, y los resultados también, para no pisar a otra persona;
 * - cada resultado que se guarda se sella antes en el servidor (T-58): el servidor vuelve a correr cada cálculo de
 *   la etapa y el resultado cita esas constancias. Si una corrida ya no se puede sellar (faltan datos o la solicitud
 *   no llegó completa), la etapa se guarda como antes, sin constancias;
 * - el ingreso con Google (T-88) es una navegación al backend, nunca un `fetch`: el servidor va a Google, vuelve y deja
 *   la misma cookie. Al volver, `GET /v1/sesion` trae el `csrf` como en cualquier arranque.
 */

type S = components['schemas']
type SesionApi = S['Sesion']
type CasoApi = S['Caso']
type CasoResumenApi = S['CasoResumen']

const METODOS_QUE_ESCRIBEN = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

interface Pedido {
  cuerpo?: unknown
  ifMatch?: number
  /** Ya se renovó el `csrf` una vez. */
  reintento?: boolean
  /** Qué hacer con una respuesta que no es JSON. */
  leer?: (respuesta: Response) => Promise<unknown>
}

const sinEspacios = (confirmacion: Confirmacion) => 'correo' in confirmacion ? { correo: confirmacion.correo.trim() } : confirmacion

/** Un archivo que arma el servidor, con el nombre que le puso. Si se corta a mitad, no sirve lo que llegó. */
const leerArchivo = (nombre: string) => async (respuesta: Response) => {
  const disposicion = respuesta.headers.get('Content-Disposition') ?? ''
  try {
    return {
      archivo: await respuesta.blob(),
      nombre: /filename="([^"]+)"/.exec(disposicion)?.[1] ?? nombre,
      huella: respuesta.headers.get('X-Iusia-Huella'),
    }
  } catch {
    throw new CasosError('SIN_CONEXION', 'La descarga se cortó antes de terminar. Volvé a intentar.')
  }
}

/** La `Sesion` sin el `csrf`, que no sale de este módulo. */
function aSesion(sesion: SesionApi): Sesion {
  const { usuario, estudio, rol, suscripcion, vence, metodos } = sesion
  return { usuario, estudio, rol, suscripcion, vence, metodos }
}

/** Donde el navegador se va: en las pruebas se cambia, porque jsdom no navega. */
export const navegador = {
  ir(url: string) {
    window.location.assign(url)
  },
  abrir(url: string) {
    return window.open(url, 'iusia-google', 'popup,width=520,height=680')
  },
}

function resumen(caso: CasoResumenApi): CasoResumen {
  return {
    id: caso.id,
    nombre: caso.nombre,
    tramite: caso.tramite,
    cliente: caso.cliente,
    responsable: caso.responsable,
    reservado: caso.reservado,
    permisos: caso.permisos,
    estado: caso.estado,
    senales: caso.senales,
    versiones: [],
    archivado: caso.archivado,
    version: caso.version,
    creado: caso.creado,
    modificado: caso.modificado,
    snapshot: { fields: {}, stages: etapasDe(caso.etapas as Etapa[], caso.modificado) },
  }
}

/** Las constancias de cada etapa, con la firma del resultado que respaldan. */
function sellosDe(resultados: Partial<Record<Etapa, S['ResultadoEntregado']>>) {
  const sellos: SellosDelCaso = {}
  for (const [etapa, r] of Object.entries(resultados) as [Etapa, S['ResultadoEntregado']][]) {
    if (r.constancias?.length) sellos[etapa] = { firma: firma(r), constancias: r.constancias }
  }
  return sellos
}

export function createApiRepositorio(baseUrl: string, fetcher: typeof fetch = (...args) => fetch(...args)): Repositorio {
  /** `GET /v1/cuentas/metodos` se pide una vez por carga: no cambia mientras corre el servidor. */
  let googleDisponible: Promise<boolean> | null = null

  let csrf: string | null = null
  /** Lo que el servidor tiene de cada caso abierto, para enviar solo los resultados que cambiaron. */
  const guardados = new Map<string, Map<Etapa, string>>()

  async function pedir<T>(metodo: string, ruta: string, { cuerpo, ifMatch, reintento, leer }: Pedido = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: leer ? '*/*' : 'application/json' }
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json'
    if (METODOS_QUE_ESCRIBEN.has(metodo) && csrf) headers['X-CSRF-Token'] = csrf
    if (ifMatch !== undefined) headers['If-Match'] = `"${ifMatch}"`

    let respuesta: Response
    try {
      respuesta = await fetcher(`${baseUrl}${ruta}`, {
        method: metodo,
        headers,
        credentials: 'include',
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      })
    } catch {
      throw new CasosError('SIN_CONEXION', 'No pudimos conectar con el servidor. Revisá la conexión y volvé a intentar.')
    }
    if (respuesta.status === 204) return undefined as T
    if (respuesta.ok && leer) return await leer(respuesta) as T
    const datos: unknown = await respuesta.json().catch(() => null)
    if (respuesta.ok) return datos as T

    const error = (datos ?? {}) as Partial<S['Error']>
    const codigo = error.codigo ?? 'ERROR'
    if (codigo === 'CSRF_INVALIDO' && !reintento) {
      await renovarCsrf()
      return pedir<T>(metodo, ruta, { cuerpo, ifMatch, reintento: true, leer })
    }
    const espera = Number(respuesta.headers.get('Retry-After')) || undefined
    throw new CasosError(codigo, error.mensaje ?? 'El servidor no pudo completar la acción.', espera)
  }

  async function renovarCsrf() {
    const sesion = await pedir<SesionApi>('GET', '/v1/sesion')
    csrf = sesion.csrf
  }

  /** Sube con cada sesión nueva: una consulta de `actual()` que llega después no pisa ese `csrf`. */
  let generacion = 0

  function recordar(sesion: SesionApi) {
    generacion += 1
    csrf = sesion.csrf
    return aSesion(sesion)
  }

  /** El caso completo del contrato, con su borrador y resultados unidos en el caso en memoria. */
  function completo(caso: CasoApi): Caso {
    const resultados = caso.resultados as Partial<Record<Etapa, S['ResultadoGuardado']>>
    guardados.set(caso.id, new Map(Object.entries(resultados).map(([etapa, r]) => [etapa as Etapa, firma(r!)])))
    const snapshot = unir(caso.borrador, resultados)
    return {
      ...resumen(caso),
      versiones: [...new Set(Object.values(resultados).map((r) => r!.version_datos))],
      snapshot: { ...snapshot, stages: Object.keys(snapshot.stages).length ? snapshot.stages : etapasDe(caso.etapas as Etapa[], caso.modificado, resultados) },
      sellos: sellosDe(resultados),
    }
  }

  /**
   * Sella cada corrida de la etapa y devuelve el cuerpo para guardarla: con las respuestas del servidor y los ids
   * de sus constancias. Si una corrida no se puede sellar por los datos (404 o 422), la etapa va sin constancias.
   */
  async function sellar(casoId: string, etapa: Etapa, entrada: ResultadoEntrada): Promise<ResultadoEntrada & { constancias?: string[] }> {
    let sellada = entrada
    const ids: string[] = []
    for (const corrida of corridas(etapa, entrada)) {
      try {
        const constancia = await pedir<S['ConstanciaDetalle']>('POST', `/v1/casos/${encodeURIComponent(casoId)}/constancias`, {
          cuerpo: { calculo: corrida.calculo, solicitud: corrida.solicitud },
        })
        sellada = conRespuesta(etapa, sellada, corrida.camino, constancia.resultado)
        ids.push(constancia.id)
      } catch (error) {
        if (error instanceof CasosError && (error.codigo === 'SIN_DATOS' || error.codigo === 'SOLICITUD_INVALIDA')) return entrada
        throw error
      }
    }
    return ids.length ? { ...sellada, constancias: ids } : entrada
  }

  /**
   * Envía los resultados que cambiaron y quita los que ya no están. Cada escritura sube la versión: si una falla, el
   * error lleva el caso como quedó (`avance`), para que el próximo intento siga desde ahí (E1-06).
   */
  async function sincronizar(caso: CasoApi, resultados: Partial<Record<Etapa, ResultadoEntrada>>) {
    const previos = guardados.get(caso.id) ?? new Map<Etapa, string>()
    let actual = caso
    try {
      for (const [etapa, entrada] of Object.entries(resultados) as [Etapa, ResultadoEntrada][]) {
        if (previos.get(etapa) === firma(entrada)) continue
        const cuerpo = await sellar(actual.id, etapa, entrada)
        actual = await pedir<CasoApi>('PUT', `/v1/casos/${actual.id}/resultados/${etapa}`, { cuerpo, ifMatch: actual.version })
      }
      for (const etapa of previos.keys()) {
        if (resultados[etapa]) continue
        actual = await pedir<CasoApi>('DELETE', `/v1/casos/${actual.id}/resultados/${etapa}`, { ifMatch: actual.version })
      }
    } catch (error) {
      if (error instanceof CasosError) error.avance = completo(actual)
      throw error
    }
    return completo(actual)
  }

  return {
    sesion: {
      async ingresar(correo, contrasena) {
        return recordar(await pedir<SesionApi>('POST', '/v1/sesion', { cuerpo: { correo: correo.trim(), contrasena } }))
      },
      async actual() {
        const inicio = generacion
        try {
          const sesion = await pedir<SesionApi>('GET', '/v1/sesion')
          return generacion === inicio ? recordar(sesion) : aSesion(sesion)
        } catch (error) {
          if (error instanceof CasosError && (error.codigo === 'SIN_SESION' || error.codigo === 'SESION_VENCIDA')) return null
          throw error
        }
      },
      async salir() {
        await pedir('DELETE', '/v1/sesion')
        csrf = null
        guardados.clear()
      },
      async crearCuenta({ nombre, correo, contrasena, invitacion }) {
        const cuerpo = { nombre: nombre.trim(), correo: correo.trim(), contrasena, acepta_terminos: true, ...(invitacion ? { invitacion } : {}) }
        return (await pedir<S['Aviso']>('POST', '/v1/cuentas', { cuerpo })).mensaje
      },
      async recuperar(correo) {
        await pedir('POST', '/v1/cuentas/recuperacion', { cuerpo: { correo: correo.trim() } })
      },
      async reenviarVerificacion(correo) {
        await pedir('POST', '/v1/cuentas/verificacion', { cuerpo: { correo: correo.trim() } })
      },
      async verificar(token) {
        return recordar(await pedir<SesionApi>('POST', '/v1/cuentas/verificacion/confirmacion', { cuerpo: { token } }))
      },
      async restablecer(token, contrasena) {
        await pedir('POST', '/v1/cuentas/recuperacion/confirmacion', { cuerpo: { token, contrasena } })
      },
      async leerInvitacion(token) {
        return pedir<S['InvitacionRecibida']>('POST', '/v1/cuentas/invitacion', { cuerpo: { token } })
      },
      async aceptarInvitacion(token) {
        guardados.clear()
        return recordar(await pedir<SesionApi>('POST', '/v1/cuentas/invitacion/aceptacion', { cuerpo: { token } }))
      },
    },
    google: {
      disponible() {
        googleDisponible ??= pedir<S['MetodosIngreso']>('GET', '/v1/cuentas/metodos').then(
          (metodos) => metodos.google,
          () => {
            googleDisponible = null
            return false
          },
        )
        return googleDisponible
      },
      async ingresar({ volver, correo, ventana, cancelar }) {
        const consulta = new URLSearchParams({ volver, ...(correo ? { correo } : {}) })
        const url = `${baseUrl}/v1/cuentas/google?${consulta}`
        if (!ventana) {
          navegador.ir(url)
          return new Promise<never>(() => undefined)
        }
        // La espera empieza antes de abrir, así no se pierde un aviso que llegue enseguida.
        const aviso = esperarAviso(cancelar)
        if (!navegador.abrir(url)) {
          throw new CasosError('VENTANA_BLOQUEADA', 'El navegador no dejó abrir la ventana de Google. Permití las ventanas emergentes para Iusia y volvé a intentar.')
        }
        const resultado = await aviso
        if (!resultado.ok) throw new CasosError(resultado.codigo, mensajeErrorGoogle(resultado.codigo))
        return recordar(await pedir<SesionApi>('GET', '/v1/sesion'))
      },
    },
    cuenta: {
      modificar: (nombre) => pedir<S['Usuario']>('PATCH', '/v1/cuenta', { cuerpo: { nombre: nombre.trim() } }),
      async cambiarContrasena(actual, nueva) {
        await pedir('POST', '/v1/cuenta/contrasena', { cuerpo: actual === null ? { nueva } : { actual, nueva } })
      },
      async darDeBaja(confirmacion) {
        await pedir('POST', '/v1/cuenta/baja', { cuerpo: sinEspacios(confirmacion) })
        csrf = null
        guardados.clear()
      },
    },
    estudio: {
      async renombrar(nombre) {
        return (await pedir<S['Estudio']>('PATCH', '/v1/estudio', { cuerpo: { nombre: nombre.trim() } })).nombre
      },
      async integrantes() {
        return (await pedir<S['ListaIntegrantes']>('GET', '/v1/estudio/integrantes')).integrantes
      },
      async quitar(usuarioId) {
        await pedir('DELETE', `/v1/estudio/integrantes/${encodeURIComponent(usuarioId)}`)
      },
      async invitaciones() {
        return (await pedir<S['ListaInvitaciones']>('GET', '/v1/estudio/invitaciones')).invitaciones
      },
      invitar: (correo) => pedir<S['Invitacion']>('POST', '/v1/estudio/invitaciones', { cuerpo: { correo: correo.trim() } }),
      async cancelarInvitacion(id) {
        await pedir('DELETE', `/v1/estudio/invitaciones/${encodeURIComponent(id)}`)
      },
      exportable: true,
      exportar: (confirmacion) => pedir('POST', '/v1/estudio/exportacion', { cuerpo: sinEspacios(confirmacion), leer: leerArchivo('iusia-estudio.zip') }),
    },
    clientes: {
      async listar() {
        const clientes: S['ClienteResumen'][] = []
        let cursor: string | null | undefined
        do {
          const consulta = new URLSearchParams({ limite: '100', ...(cursor ? { cursor } : {}) })
          const pagina = await pedir<S['ListaClientes']>('GET', `/v1/clientes?${consulta}`)
          clientes.push(...pagina.clientes)
          cursor = pagina.siguiente
        } while (cursor)
        return clientes
      },
      obtener: (id) => pedir<S['Cliente']>('GET', `/v1/clientes/${encodeURIComponent(id)}`),
      crear: (datos) => pedir<S['Cliente']>('POST', '/v1/clientes', { cuerpo: datos }),
      modificar: (id, { cambios, version }) => pedir<S['Cliente']>('PATCH', `/v1/clientes/${encodeURIComponent(id)}`, { cuerpo: cambios, ifMatch: version }),
      async borrar(id) {
        await pedir('DELETE', `/v1/clientes/${encodeURIComponent(id)}`)
      },
    },
    casos: {
      /** Todos los casos sin archivar, página por página (el filtro y la búsqueda siguen en la pantalla). */
      async listar() {
        const casos: CasoResumen[] = []
        let cursor: string | null | undefined
        do {
          const consulta = new URLSearchParams({ limite: '100', ...(cursor ? { cursor } : {}) })
          const pagina = await pedir<S['ListaCasos']>('GET', `/v1/casos?${consulta}`)
          casos.push(...pagina.casos.map(resumen))
          cursor = pagina.siguiente
        } while (cursor)
        return casos
      },
      async listarPapelera() {
        const archivados: CasoResumen[] = []
        let cursor: string | null | undefined
        do {
          const consulta = new URLSearchParams({ estado: 'archivado', limite: '100', ...(cursor ? { cursor } : {}) })
          const pagina = await pedir<S['ListaCasos']>('GET', `/v1/casos?${consulta}`)
          archivados.push(...pagina.casos.map(resumen))
          cursor = pagina.siguiente
        } while (cursor)

        const vigentes: CasoResumen[] = []
        for (const caso of archivados) {
          if (estaVencidoEnPapelera(caso)) {
            // Lo borra el titular cuando entra; a los demás ya no se les muestra.
            if (!caso.permisos.borrar) continue
            try {
              await pedir('DELETE', `/v1/casos/${encodeURIComponent(caso.id)}`)
            } catch (error) {
              if (!(error instanceof CasosError) || !['SIN_PERMISO', 'NO_ENCONTRADO', 'CONFLICTO'].includes(error.codigo)) {
                throw error
              }
            }
          } else {
            vigentes.push(caso)
          }
        }
        return vigentes
      },
      async obtener(id) {
        return completo(await pedir<CasoApi>('GET', `/v1/casos/${encodeURIComponent(id)}`))
      },
      async crear({ nombre, tramite, snapshot, clienteId, reservado }) {
        const { borrador, resultados } = separar(snapshot)
        const cuerpo = { nombre: nombre.trim(), tramite, borrador, ...(reservado ? { reservado } : {}) }
        const creado = await pedir<CasoApi>('POST', '/v1/casos', { cuerpo: { ...cuerpo, ...(clienteId ? { cliente_id: clienteId } : {}) } })
          .catch((error: unknown) => {
            // El cliente se pudo borrar mientras tanto: lo cargado se guarda igual, sin cliente.
            if (!clienteId || !(error instanceof CasosError) || error.codigo !== 'SOLICITUD_INVALIDA') throw error
            return pedir<CasoApi>('POST', '/v1/casos', { cuerpo })
          })
        guardados.set(creado.id, new Map())
        return sincronizar(creado, resultados)
      },
      async guardar(id, { snapshot, version, nombre }) {
        const { borrador, resultados } = separar(snapshot)
        const cuerpo = { borrador, ...(nombre?.trim() ? { nombre: nombre.trim() } : {}) }
        const modificado = await pedir<CasoApi>('PATCH', `/v1/casos/${encodeURIComponent(id)}`, { cuerpo, ifMatch: version })
        return sincronizar(modificado, resultados)
      },
      async guardarBorrador(id, { snapshot, version, nombre }) {
        const borrador = borradorParaAutoguardar(snapshot, new Set(guardados.get(id)?.keys()))
        const cuerpo = { borrador, ...(nombre?.trim() ? { nombre: nombre.trim() } : {}) }
        return completo(await pedir<CasoApi>('PATCH', `/v1/casos/${encodeURIComponent(id)}`, { cuerpo, ifMatch: version }))
      },
      async modificarFicha(id, { version, ...cambios }) {
        return completo(await pedir<CasoApi>('PATCH', `/v1/casos/${encodeURIComponent(id)}`, { cuerpo: cambios, ifMatch: version }))
      },
      async archivar(id, archivado) {
        await pedir(archivado ? 'POST' : 'DELETE', `/v1/casos/${encodeURIComponent(id)}/archivo`)
      },
      async eliminarDefinitivo(id) {
        await pedir('DELETE', `/v1/casos/${encodeURIComponent(id)}`)
      },
      async accesos(id) {
        return pedir<S['AccesosCaso']>('GET', `/v1/casos/${encodeURIComponent(id)}/accesos`)
      },
      async darAcceso(id, usuarioId, nivel) {
        const ruta = `/v1/casos/${encodeURIComponent(id)}/accesos/${encodeURIComponent(usuarioId)}`
        return pedir<S['AccesosCaso']>(nivel ? 'PUT' : 'DELETE', ruta, nivel ? { cuerpo: { nivel } } : {})
      },
      async reservar(id, reservado) {
        return pedir<S['AccesosCaso']>(reservado ? 'POST' : 'DELETE', `/v1/casos/${encodeURIComponent(id)}/reserva`)
      },
    },
    tareas: {
      async pendientes() {
        const tareas: S['Tarea'][] = []
        let hoy = ''
        let cursor: string | null | undefined
        do {
          const consulta = new URLSearchParams({ limite: '100', ...(cursor ? { cursor } : {}) })
          const pagina = await pedir<S['ListaTareas']>('GET', `/v1/tareas?${consulta}`)
          tareas.push(...pagina.tareas)
          hoy = pagina.hoy
          cursor = pagina.siguiente
        } while (cursor)
        return { hoy, tareas }
      },
      hechas({ responsable, sinResponsable, cursor }) {
        const consulta = new URLSearchParams({
          estado: 'hecha', ...(responsable ? { responsable } : {}), ...(sinResponsable ? { sin_responsable: 'true' } : {}), ...(cursor ? { cursor } : {}),
        })
        return pedir<S['ListaTareas']>('GET', `/v1/tareas?${consulta}`)
      },
      delCaso: (casoId) => pedir<S['TareasDelCaso']>('GET', `/v1/casos/${encodeURIComponent(casoId)}/tareas`),
      crear: (casoId, datos) => pedir<S['Tarea']>('POST', `/v1/casos/${encodeURIComponent(casoId)}/tareas`, { cuerpo: datos }),
      modificar: (id, { cambios, version }) => pedir<S['Tarea']>('PATCH', `/v1/tareas/${encodeURIComponent(id)}`, { cuerpo: cambios, ifMatch: version }),
      completar: (id, hecha) => pedir<S['Tarea']>(hecha ? 'POST' : 'DELETE', `/v1/tareas/${encodeURIComponent(id)}/completada`),
      async borrar(id) {
        await pedir('DELETE', `/v1/tareas/${encodeURIComponent(id)}`)
      },
    },
    entregas: {
      delCaso: (casoId) => pedir<S['EntregasDelCaso']>('GET', `/v1/casos/${encodeURIComponent(casoId)}/entregas`),
      registrar: (casoId, datos, version) => pedir<S['Entrega']>('POST', `/v1/casos/${encodeURIComponent(casoId)}/entregas`, { cuerpo: datos, ifMatch: version }),
      async abrir(casoId, entregaId) {
        const { caso, ...entrega } = await pedir<S['EntregaDetalle']>('GET', `/v1/casos/${encodeURIComponent(casoId)}/entregas/${encodeURIComponent(entregaId)}`)
        if (!caso) return entrega
        const { nombre, cliente, estudio, borrador, resultados } = caso
        return { ...entrega, caso: { nombre, cliente, estudio, snapshot: unir(borrador, resultados), sellos: sellosDe(resultados) } }
      },
    },
    constancias: {
      sellado: true,
      async listar(casoId) {
        const lista = await pedir<S['ListaConstancias']>('GET', `/v1/casos/${encodeURIComponent(casoId)}/constancias`)
        return lista.constancias as Constancia[]
      },
      async reproducir(casoId, constanciaId) {
        return pedir<S['ReproduccionConstancia']>(
          'POST', `/v1/casos/${encodeURIComponent(casoId)}/constancias/${encodeURIComponent(constanciaId)}/reproduccion`,
        )
      },
      async comparar(casoId, a, b) {
        return pedir<S['DiferenciasConstancias']>(
          'GET', `/v1/casos/${encodeURIComponent(casoId)}/constancias/${encodeURIComponent(a)}/diferencias/${encodeURIComponent(b)}`,
        )
      },
      documento: (casoId, constanciaId, formato) => pedir(
        'GET',
        `/v1/casos/${encodeURIComponent(casoId)}/constancias/${encodeURIComponent(constanciaId)}/documento?formato=${formato}`,
        { leer: leerArchivo(`iusia-constancia.${formato}`) },
      ),
    },
  }
}
