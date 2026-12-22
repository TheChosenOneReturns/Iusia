import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { useCaseStore, type CaseStore } from '../caso/caseStore'
import { contenidoDe, firmaDelBorrador, firmaEstable, pisadas, type Contenido } from './contenido'
import { borradorParaAutoguardar, separar } from './resultados'
import { soloLectura, useSession, type CasoAbierto, type SessionValue } from './session'
import { CasosError, puedeGuardar, type CaseSnapshot, type Caso, type ClienteCitado, type Repositorio, type Tramite } from './types'

/** Espera desde el último cambio antes de guardar: escribir un importe no dispara un guardado por tecla. */
export const ESPERA_AUTOGUARDADO = 1500
/** Sin conexión se vuelve a intentar solo: a los 5 s y cada vez más espaciado, hasta una vez por minuto (E1-06). */
const PRIMER_REINTENTO = 5_000
const REINTENTO_MAXIMO = 60_000

/**
 * Por qué se detuvo el autoguardado: cada causa tiene su salida (revisar, reingresar o guardar una copia).
 * `permiso`: el caso se ve, pero ya no se puede cambiar. `borrado`: no está más, o la persona dejó de verlo; el
 * servidor responde lo mismo en los dos casos (E4-02).
 */
export type CausaDePausa = 'conflicto' | 'sesion' | 'suscripcion' | 'borrado' | 'permiso'

export type EstadoAutoguardado =
  | { estado: 'inactivo' }
  | { estado: 'guardando' }
  | { estado: 'guardado'; hora: Date }
  | { estado: 'pausado'; causa: CausaDePausa; mensaje: string }
  | { estado: 'error'; mensaje: string }

let actual: EstadoAutoguardado = { estado: 'inactivo' }
const oyentes = new Set<() => void>()

function cambiar(siguiente: EstadoAutoguardado) {
  actual = siguiente
  for (const oyente of oyentes) oyente()
}

/** Estado del autoguardado, para mostrarlo junto a «Guardar» (DESIGN.md §3.7). */
export function useEstadoAutoguardado() {
  return useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    () => actual,
    () => actual,
  )
}

/** Otra sesión cambió el caso abierto: lo que quedó guardado y lo último que las dos tenían igual (E1-06). */
export interface Conflicto {
  vigente: Caso
  base: Contenido
}

let conflicto: Conflicto | null = null
let revisando = false

function cambiarConflicto(siguiente: Conflicto | null, revisar = revisando) {
  conflicto = siguiente
  revisando = Boolean(siguiente) && revisar
  for (const oyente of oyentes) oyente()
}

/** Abre la revisión de los cambios del conflicto pendiente, si hay uno. */
export function revisarConflicto() {
  if (conflicto) cambiarConflicto(conflicto, true)
}

/** Cierra la revisión sin decidir: el autoguardado sigue en pausa y nada se reemplaza. */
export function posponerConflicto() {
  cambiarConflicto(conflicto, false)
}

/** El conflicto que se está revisando; `null` si no hay ninguno o la persona lo dejó para después. */
export function useConflictoEnRevision() {
  const leer = () => (revisando ? conflicto : null)
  return useSyncExternalStore(
    (oyente) => {
      oyentes.add(oyente)
      return () => oyentes.delete(oyente)
    },
    leer,
    leer,
  )
}

const SIN_CONTENIDO: Contenido = new Map()

/**
 * Lo que esta pestaña sabe del caso abierto: la firma del último borrador guardado, el contenido de la última versión
 * que vio del servidor y el envío en curso, por si la respuesta se pierde.
 */
const seguimiento: { abierto: CasoAbierto | null; caso: string | null; firma: string; base: Contenido; enviado?: Contenido } = {
  abierto: null, caso: null, firma: '', base: SIN_CONTENIDO,
}

/** El caso que se acaba de abrir del servidor: de acá en más, guardar compara contra esta versión. */
export function seguirCaso(caso: Caso) {
  anotarVersion(caso.id, caso.version)
  Object.assign(seguimiento, {
    abierto: aAbierto(caso), caso: caso.id, firma: firmaDelBorrador(caso.snapshot), base: contenidoDe(caso.snapshot), enviado: undefined,
  })
  cambiarConflicto(null)
  marcarResultadosGuardados(caso.id, caso.snapshot)
}

export function aAbierto({ id, nombre, version, cliente, sellos, responsable, reservado, permisos }: Caso): CasoAbierto {
  return { id, nombre, version, cliente, sellos, responsable: responsable.nombre, reservado, permisos }
}

/** El cliente de un caso que se está por crear: el del caso que se copia o, si no hay, el que se eligió al empezar (T-201). */
function clienteDelNuevo(store: CaseStore) {
  const { abierto } = seguimiento
  return (abierto ? abierto.cliente : store.get<ClienteCitado | undefined>('carga.cliente'))?.id
}

let cola: Promise<unknown> = Promise.resolve()
/** La última versión que dejó el autoguardado en cada caso, para que «Guardar» escriba sobre esa. */
const versiones = new Map<string, number>()

/** La versión vigente de un caso: la que dejó el autoguardado si es más nueva que la del caso abierto. */
export function versionVigente(id: string, version: number) {
  return Math.max(version, versiones.get(id) ?? 0)
}

/** Anota la versión que devolvió un guardado, del autoguardado o de «Guardar». */
export function anotarVersion(id: string, version: number) {
  versiones.set(id, versionVigente(id, version))
}

/**
 * Corre los guardados de a uno: el autoguardado y «Guardar» comparten la versión del caso (`If-Match`), y dos
 * escrituras a la vez darían un conflicto con uno mismo.
 */
export function enOrden<T>(accion: () => Promise<T>): Promise<T> {
  const siguiente = cola.then(accion, accion)
  cola = siguiente.catch(() => undefined)
  return siguiente
}

/** Hay algo que valga un caso nuevo: datos de la carga o un resultado. Pasar de paso o elegir el modo, no. */
export function tieneContenido(fields: Record<string, unknown>) {
  const lista = (clave: string) => Array.isArray(fields[clave]) && (fields[clave] as unknown[]).length > 0
  const datos = fields['carga.datos'] as { fecha_cese?: string; periodo_alta?: string; afiliado?: { fecha_nacimiento?: string } } | undefined
  return lista('carga.servicios') || lista('carga.remuneraciones')
    || Boolean(datos?.fecha_cese || datos?.periodo_alta || datos?.afiliado?.fecha_nacimiento)
    || Object.keys(separar({ fields, stages: {} }).resultados).length > 0
}

const fechaCorta = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' })

/** El nombre del caso nuevo: el de la Historia Laboral si la persona lo eligió, o uno que diga de cuándo es. */
export function nombreDelBorrador(store: CaseStore, hoy = new Date()) {
  const nombre = store.get<string | undefined>('carga.nombre')?.trim()
  return nombre || `Borrador del ${fechaCorta.format(hoy)}`
}

function tramiteDe(pathname: string): Tramite {
  if (pathname.startsWith('/retiro-invalidez')) return 'retiro_invalidez'
  if (pathname.startsWith('/pension')) return 'pension'
  return 'jubilacion_ordinaria'
}

function causaDe(error: unknown): CausaDePausa | undefined {
  if (!(error instanceof CasosError)) return undefined
  if (error.codigo === 'CONFLICTO') return 'conflicto'
  if (error.codigo === 'SESION_VENCIDA' || error.codigo === 'SIN_SESION') return 'sesion'
  if (error.codigo === 'SUSCRIPCION_VENCIDA') return 'suscripcion'
  if (error.codigo === 'NO_ENCONTRADO') return 'borrado'
  if (error.codigo === 'SIN_PERMISO') return 'permiso'
  return undefined
}

const MENSAJES: Record<Exclude<CausaDePausa, 'suscripcion' | 'permiso'>, string> = {
  conflicto: 'Este caso cambió en otra sesión. Lo tuyo sigue en pantalla: revisá los cambios antes de guardar.',
  sesion: 'Tu sesión venció: ingresá de nuevo para guardar el borrador.',
  borrado: 'Este caso ya no está, o dejaste de tener acceso. Lo tuyo sigue en pantalla: guardá una copia.',
}

/** Deja el estado que corresponde a un guardado que falló. Devuelve si vale la pena volver a intentar solo. */
function anotarFallo(error: unknown) {
  const causa = causaDe(error)
  if (causa) {
    const { message } = error as Error
    cambiar({
      estado: 'pausado', causa,
      mensaje: causa === 'suscripcion' ? message : causa === 'permiso' ? `${message} Lo tuyo sigue en pantalla: guardá una copia.` : MENSAJES[causa],
    })
    return false
  }
  const invalida = error instanceof CasosError && error.codigo === 'SOLICITUD_INVALIDA'
  cambiar({
    estado: 'error',
    mensaje: invalida ? `No pudimos guardar el borrador: ${error.message}` : 'No pudimos guardar el borrador. Lo volvemos a intentar solos.',
  })
  return !invalida
}

type Conexion = Pick<SessionValue, 'conSesion' | 'setCasoAbierto' | 'casoAbierto' | 'sesion'>

/**
 * Escribe sobre la versión vigente del caso. Si otra sesión lo cambió, mira qué: cuando nada de lo suyo se perdería
 * (renombró el caso, hicieron lo mismo, o era un envío propio que se cortó), toma esa versión y sigue. Si se
 * perdería algo, no escribe: deja el conflicto para revisar (E1-06).
 */
async function sinPisar(
  session: Conexion, store: CaseStore, caso: CasoAbierto, reingresar: boolean,
  escribir: (repo: Repositorio, version: number) => Promise<Caso>,
): Promise<Caso> {
  for (let intento = 0; ; intento += 1) {
    try {
      return await session.conSesion((repo) => escribir(repo, versionVigente(caso.id, caso.version)), { reingresar })
    } catch (error) {
      if (!(error instanceof CasosError)) throw error
      if (error.avance) {
        // Se guardó una parte: la próxima escritura sigue desde ahí, sin chocar con uno mismo.
        anotarVersion(caso.id, error.avance.version)
        seguimiento.base = contenidoDe(error.avance.snapshot)
      }
      if (error.codigo !== 'CONFLICTO') throw error
      const vigente = await session.conSesion((repo) => repo.casos.obtener(caso.id), { reingresar })
      const cambios = pisadas({
        base: seguimiento.base, vigente: contenidoDe(vigente.snapshot), local: contenidoDe(store.snapshot()), enviado: seguimiento.enviado,
      })
      if (cambios.length > 0 || intento >= 2) {
        cambiarConflicto({ vigente, base: seguimiento.base })
        throw error
      }
      anotarVersion(caso.id, vigente.version)
      seguimiento.base = contenidoDe(vigente.snapshot)
      if (vigente.nombre !== caso.nombre) {
        seguimiento.abierto = { ...caso, nombre: vigente.nombre, version: vigente.version }
        session.setCasoAbierto(seguimiento.abierto)
      }
    }
  }
}

/** Un guardado que llegó entero: la base, la versión y el estado pasan a ser los de esa respuesta. */
function anotarGuardado(session: Conexion, caso: Caso, firma: string) {
  const anterior = seguimiento.abierto
  const siguiente = { ...aAbierto(caso), sellos: caso.sellos ?? (anterior?.id === caso.id ? anterior.sellos : undefined) }
  anotarVersion(caso.id, caso.version)
  Object.assign(seguimiento, { abierto: siguiente, caso: caso.id, firma, base: contenidoDe(caso.snapshot), enviado: undefined })
  cambiarConflicto(null)
  session.setCasoAbierto(siguiente)
  cambiar({ estado: 'guardado', hora: new Date() })
}

/**
 * La copia de un caso reservado también lo es: si no, la vería todo el estudio. Con un caso que desapareció no se
 * sabe si lo borraron o lo reservaron, y ahí también se guarda reservada (E4-02).
 */
function copiaReservada(session: Conexion, original: CasoAbierto | null) {
  const desaparecio = actual.estado === 'pausado' && actual.causa === 'borrado'
  return Boolean(original?.reservado || (desaparecio && (session.sesion?.estudio.integrantes ?? 1) > 1))
}

/** Guarda el caso entero, con sus resultados: sobre el abierto, o como uno nuevo si no hay o se pide `aparte`. */
async function escribirTodo(session: Conexion, store: CaseStore, { nombre, tramite, aparte }: { nombre?: string; tramite: Tramite; aparte?: boolean }) {
  // Lo que se calcule mientras se guarda no entró en este envío: queda como «sin guardar».
  const snapshot = store.snapshot()
  const firma = firmaDelBorrador(snapshot, store.getIniciales())
  const enPantalla = controlador ? seguimiento.abierto : session.casoAbierto
  const abierto = aparte ? null : enPantalla
  if (!aparte) seguimiento.enviado = contenidoDe(snapshot)
  try {
    const caso = abierto
      ? await sinPisar(session, store, abierto, true, (repo, version) => repo.casos.guardar(abierto.id, { snapshot, version, nombre }))
      : await session.conSesion((repo) => repo.casos.crear({ nombre: nombre ?? nombreDelBorrador(store), tramite, snapshot, clienteId: clienteDelNuevo(store), reservado: Boolean(aparte) && copiaReservada(session, enPantalla) }))
    anotarGuardado(session, caso, firma)
    if (nombre) marcarCasoNombrado(caso.id)
    marcarResultadosGuardados(caso.id, snapshot)
    return caso
  } catch (error) {
    // El caso nuevo llegó a crearse: el próximo intento sigue con ese, en lugar de crear otro igual.
    if (!abierto && error instanceof CasosError && error.avance) {
      anotarGuardado(session, error.avance, firma)
      if (nombre) marcarCasoNombrado(error.avance.id)
    }
    if (causaDe(error)) anotarFallo(error)
    throw error
  }
}

/** «Guardar»: el borrador y los resultados, en orden con el autoguardado. Con `aparte`, en una copia. */
export function guardarCaso(session: Conexion, store: CaseStore, opciones: { nombre?: string; tramite: Tramite; aparte?: boolean }) {
  return enOrden(() => escribirTodo(session, store, opciones))
}

/** Lo de la pantalla ya no se puede guardar en el caso abierto: hay que hacer una copia (E4-02). */
export function useSoloEnCopia(caso: CasoAbierto | null) {
  const estado = useEstadoAutoguardado()
  return Boolean(caso) && (soloLectura(caso) || (estado.estado === 'pausado' && (estado.causa === 'permiso' || estado.causa === 'borrado')))
}

/** Los permisos del caso abierto cambiaron: se dio o se quitó un acceso, se reservó o lo lleva otra persona. */
export function actualizarPermisos(session: Pick<SessionValue, 'casoAbierto' | 'setCasoAbierto'>, caso: Pick<Caso, 'id' | 'responsable' | 'reservado' | 'permisos'>) {
  if (session.casoAbierto?.id !== caso.id) return
  const { responsable, reservado, permisos } = caso
  const siguiente = { ...session.casoAbierto, responsable: responsable.nombre, reservado, permisos }
  seguimiento.abierto = siguiente
  session.setCasoAbierto(siguiente)
  // Si volvió a poder cambiarlo, lo que había quedado en pausa se guarda.
  if (permisos.editar && actual.estado === 'pausado' && actual.causa === 'permiso') {
    cambiar({ estado: 'inactivo' })
    void guardarYa()
  }
}

/**
 * La decisión de la persona ante un conflicto, después de ver los cambios. `guardado` trae lo del servidor y descarta
 * lo de la pantalla; `aparte` deja los dos, cada uno en su caso; `mio` reemplaza lo guardado. Si mientras tanto
 * volvió a cambiar, `mio` no escribe y deja el conflicto nuevo a la vista.
 */
export function resolverConflicto(session: Conexion, store: CaseStore, eleccion: 'guardado' | 'aparte' | 'mio', nombre?: string) {
  return enOrden(async () => {
    if (!conflicto) return undefined
    const { vigente } = conflicto
    if (eleccion === 'guardado') {
      store.restore(vigente.snapshot, { enPantalla: true })
      seguirCaso(vigente)
      session.setCasoAbierto(aAbierto(vigente))
      cambiar({ estado: 'inactivo' })
      return vigente
    }
    if (eleccion === 'aparte') return escribirTodo(session, store, { nombre, tramite: vigente.tramite, aparte: true })
    anotarVersion(vigente.id, vigente.version)
    seguimiento.base = contenidoDe(vigente.snapshot)
    return escribirTodo(session, store, { tramite: vigente.tramite })
  })
}

/** Lo que se perdería al cerrar el caso ahora: cambios de la carga o resultados calculados. */
export interface Pendiente {
  borrador: boolean
  resultados: boolean
}

interface Controlador {
  guardarYa(opciones?: { reingresar?: boolean }): Promise<void>
  pendiente(): Pendiente
}

/** El autoguardado de la plataforma, mientras está a la vista. */
let controlador: Controlador | null = null

/** Guarda el borrador ahora, sin esperar. Con `reingresar`, si la sesión venció, pide ingresar y sigue. */
export function guardarYa(opciones?: { reingresar?: boolean }) {
  return controlador?.guardarYa(opciones) ?? Promise.resolve()
}

export function loPendiente(): Pendiente {
  return controlador?.pendiente() ?? { borrador: false, resultados: false }
}

/**
 * Guarda solo la carga como borrador, sin sellar (T-65). Con sesión y un caso abierto, guarda cada cambio; sin caso
 * abierto, crea uno en cuanto hay datos, con el nombre de la Historia Laboral o «Borrador del …». El caso de ejemplo
 * no se guarda. Un conflicto o una sesión vencida lo pausan sin interrumpir: lo dice el estado. Se reanuda al
 * reingresar, al resolver el conflicto o al abrir otro caso, y sin conexión vuelve a intentar solo (E1-06).
 */
export function useAutoguardado() {
  const store = useCaseStore()
  const session = useSession()
  const { pathname } = useLocation()
  const sesion = useRef<SessionValue>(session)
  const ruta = useRef(pathname)
  sesion.current = session
  ruta.current = pathname

  useEffect(() => {
    const id = session.casoAbierto?.id ?? null
    seguimiento.abierto = session.casoAbierto
    if (!store || seguimiento.caso === id) return
    // Un caso abierto sin pasar por `seguirCaso` ya está guardado tal como quedó en memoria.
    const snapshot = store.snapshot()
    Object.assign(seguimiento, id
      ? { caso: id, firma: firmaDelBorrador(snapshot, store.getIniciales()), base: contenidoDe(snapshot), enviado: undefined }
      : { caso: null, firma: '', base: SIN_CONTENIDO, enviado: undefined })
  }, [session.casoAbierto, store])

  useEffect(() => {
    if (!store) return
    let temporizador: number | undefined
    let fallos = 0

    const programar = (espera: number) => {
      window.clearTimeout(temporizador)
      temporizador = window.setTimeout(() => void guardar(), espera)
    }

    const guardar = ({ reingresar = false } = {}) => enOrden(async () => {
      window.clearTimeout(temporizador)
      const s = sesion.current
      if (s.estado !== 'activa' || !puedeGuardar(s.sesion) || store.get('carga.ejemplo')) return
      const snapshot = store.snapshot()
      const caso = seguimiento.abierto
      if (soloLectura(caso) || (!caso && !tieneContenido(snapshot.fields))) return
      const firma = firmaDelBorrador(snapshot, store.getIniciales())
      // El nombre que se eligió al importar la Historia Laboral renombra el caso abierto (por ejemplo, «Borrador del …»),
      // salvo que ya estuviera en la versión guardada: ahí el nombre del caso se cambió después, a propósito.
      const elegido = store.get<string | undefined>('carga.nombre')?.trim()
      const renombre = caso && elegido && elegido !== caso.nombre && seguimiento.base.get('carga.nombre') !== firmaEstable(store.get('carga.nombre'))
        ? elegido
        : undefined
      if (!renombre && firma === seguimiento.firma && seguimiento.caso === (caso?.id ?? null)) return
      if (actual.estado === 'pausado' && !reingresar && seguimiento.caso === (caso?.id ?? null)) return
      cambiar({ estado: 'guardando' })
      const borrador = borradorParaAutoguardar(snapshot, new Set())
      seguimiento.enviado = contenidoDe(borrador)
      try {
        const guardado = caso
          ? await sinPisar(s, store, caso, reingresar, (repo, version) => repo.casos.guardarBorrador(caso.id, { snapshot, version, nombre: renombre }))
          : await s.conSesion((repo) => repo.casos.crear({ nombre: nombreDelBorrador(store), tramite: tramiteDe(ruta.current), snapshot: borrador, clienteId: clienteDelNuevo(store) }), { reingresar })
        fallos = 0
        anotarGuardado(sesion.current, guardado, firma)
        if (!caso && !elegido) {
          borradoresAutomaticos.add(guardado.id)
          emitirResultados()
        } else if (renombre) {
          marcarCasoNombrado(guardado.id)
        }
      } catch (error) {
        if (anotarFallo(error)) {
          programar(Math.min(REINTENTO_MAXIMO, PRIMER_REINTENTO * 2 ** fallos))
          fallos += 1
        }
      }
    })

    const pendiente = (): Pendiente => {
      if (sesion.current.estado !== 'activa' || store.get('carga.ejemplo')) return { borrador: false, resultados: false }
      const snapshot = store.snapshot()
      const caso = seguimiento.abierto
      const resultados = firmaResultados(snapshot)
      return {
        borrador: Boolean(caso || tieneContenido(snapshot.fields)) && firmaDelBorrador(snapshot, store.getIniciales()) !== seguimiento.firma,
        resultados: resultados !== '' && (!caso || resultadosGuardados.get(caso.id) !== resultados),
      }
    }

    // Cerrar o recargar con algo sin guardar: el navegador pregunta antes (y no deja elegir el texto).
    const alCerrar = (event: BeforeUnloadEvent) => {
      const { borrador, resultados } = pendiente()
      if (borrador || resultados) event.preventDefault()
    }
    // Al pasar a otra pestaña o guardar el teléfono no se espera: quizás no vuelva.
    const alOcultar = () => { if (document.visibilityState === 'hidden') void guardar() }
    const alConectar = () => { if (actual.estado === 'error') void guardar() }

    controlador = { guardarYa: guardar, pendiente }
    const quitar = store.subscribe(() => programar(ESPERA_AUTOGUARDADO))
    window.addEventListener('beforeunload', alCerrar)
    window.addEventListener('online', alConectar)
    document.addEventListener('visibilitychange', alOcultar)
    return () => {
      controlador = null
      quitar()
      window.clearTimeout(temporizador)
      window.removeEventListener('beforeunload', alCerrar)
      window.removeEventListener('online', alConectar)
      document.removeEventListener('visibilitychange', alOcultar)
    }
  }, [store])

  // Abrir otro caso, o cerrar el actual, reanuda el autoguardado y deja atrás el conflicto del anterior.
  useEffect(() => {
    if (conflicto && conflicto.vigente.id !== session.casoAbierto?.id) cambiarConflicto(null)
    if (actual.estado === 'pausado' || actual.estado === 'error') cambiar({ estado: 'inactivo' })
  }, [session.casoAbierto?.id])

  // Con la sesión renovada, lo que quedó en pausa se guarda enseguida.
  useEffect(() => {
    if (actual.estado !== 'pausado' || (actual.causa !== 'sesion' && actual.causa !== 'suscripcion')) return
    cambiar({ estado: 'inactivo' })
    void guardarYa()
  }, [session.sesion])
}

const versionCero = () => 0
const sinCambio = () => () => undefined
const resultadosGuardados = new Map<string, string>()
const borradoresAutomaticos = new Set<string>()
const resultadoOyentes = new Set<() => void>()
let resultadosVersion = 0

function emitirResultados() {
  resultadosVersion += 1
  for (const oyente of resultadoOyentes) oyente()
}

/** Indica si el caso abierto fue creado automáticamente con el nombre genérico «Borrador del …». */
export function esBorradorAutomatico(casoId?: string | null) {
  return Boolean(casoId && borradoresAutomaticos.has(casoId))
}

/** Marca un caso como nombrado explícitamente por la persona (sale del estado «Borrador del …»). */
export function marcarCasoNombrado(casoId: string) {
  if (!borradoresAutomaticos.delete(casoId)) return
  emitirResultados()
}

/** Hook reactivo para saber si el caso abierto sigue siendo un borrador automático sin nombre elegido. */
export function useEsBorradorAutomatico(casoId?: string | null) {
  useSyncExternalStore(
    (oyente) => {
      resultadoOyentes.add(oyente)
      return () => resultadoOyentes.delete(oyente)
    },
    () => resultadosVersion,
    () => resultadosVersion,
  )
  return esBorradorAutomatico(casoId)
}

/** Firma de los resultados presentes en el caso en memoria; vacía si aún no se calculó ninguno. */
export function firmaResultados(snapshot: CaseSnapshot) {
  const { resultados } = separar(snapshot)
  const claves = Object.keys(resultados).sort()
  if (claves.length === 0) return ''
  return JSON.stringify(claves.map((clave) => [clave, resultados[clave as keyof typeof resultados]]))
}

/** Registra que los resultados del snapshot actual ya quedaron guardados explícitamente en `casoId`. */
export function marcarResultadosGuardados(casoId: string, snapshot: CaseSnapshot) {
  resultadosGuardados.set(casoId, firmaResultados(snapshot))
  emitirResultados()
}

/** Si los resultados en memoria son los que se guardaron en ese caso. Sin resultados, no hay nada guardado. */
export function resultadosEstanGuardados(casoId: string, snapshot: CaseSnapshot) {
  const firma = firmaResultados(snapshot)
  return firma !== '' && resultadosGuardados.get(casoId) === firma
}

/** Indica si hay resultados calculados en memoria que aún no se guardaron en el caso abierto. */
export function useResultadosSinGuardar(casoId?: string | null) {
  const store = useCaseStore()
  useSyncExternalStore(store?.subscribe ?? sinCambio, store?.getVersion ?? versionCero, store?.getVersion ?? versionCero)
  useSyncExternalStore(
    (oyente) => {
      resultadoOyentes.add(oyente)
      return () => resultadoOyentes.delete(oyente)
    },
    () => resultadosVersion,
    () => resultadosVersion,
  )
  if (!store) return false
  const firma = firmaResultados(store.snapshot())
  if (!firma) return false
  if (!casoId) return true
  return resultadosGuardados.get(casoId) !== firma
}

/** Para los tests: vuelve al estado inicial entre casos. */
export function reiniciarAutoguardado() {
  cola = Promise.resolve()
  versiones.clear()
  resultadosGuardados.clear()
  borradoresAutomaticos.clear()
  Object.assign(seguimiento, { abierto: null, caso: null, firma: '', base: SIN_CONTENIDO, enviado: undefined })
  cambiarConflicto(null)
  emitirResultados()
  cambiar({ estado: 'inactivo' })
}
