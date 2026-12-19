import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { useCaseStore, type CaseStore } from '../caso/caseStore'
import { borradorParaAutoguardar, separar } from './resultados'
import { useSession, type SessionValue } from './session'
import { CasosError, puedeGuardar, type CaseSnapshot, type Tramite } from './types'

/** Espera desde el último cambio antes de guardar: escribir un importe no dispara un guardado por tecla. */
export const ESPERA_AUTOGUARDADO = 1500

export type EstadoAutoguardado =
  | { estado: 'inactivo' }
  | { estado: 'guardando' }
  | { estado: 'guardado'; hora: Date }
  | { estado: 'pausado' | 'error'; mensaje: string }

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

function mensajeDe(error: unknown) {
  if (error instanceof CasosError) {
    if (error.codigo === 'CONFLICTO') return 'Otra persona cambió este caso: abrilo de nuevo para seguir guardando.'
    if (error.codigo === 'SESION_VENCIDA' || error.codigo === 'SIN_SESION') return 'Tu sesión venció: ingresá de nuevo para guardar el borrador.'
    if (error.codigo === 'SUSCRIPCION_VENCIDA') return error.message
  }
  return 'No pudimos guardar el borrador. Lo vamos a intentar con el próximo cambio.'
}

/**
 * Guarda solo la carga como borrador, sin sellar (T-65). Con sesión y un caso abierto, guarda cada cambio; sin caso
 * abierto, crea uno en cuanto hay datos, con el nombre de la Historia Laboral o «Borrador del …». El caso de ejemplo
 * no se guarda. Un conflicto o una sesión vencida pausan el autoguardado sin interrumpir: lo dice el estado.
 */
export function useAutoguardado() {
  const store = useCaseStore()
  const session = useSession()
  const { pathname } = useLocation()
  const sesion = useRef<SessionValue>(session)
  const ruta = useRef(pathname)
  // El caso abierto más reciente: el que acaba de crear el autoguardado todavía no llegó al estado de React.
  const abierto = useRef(session.casoAbierto)
  // Lo último guardado (o abierto): lo que es igual no se vuelve a mandar.
  const ultimo = useRef({ cuerpo: '', caso: null as string | null })
  sesion.current = session
  ruta.current = pathname

  useEffect(() => {
    abierto.current = session.casoAbierto
    // Un caso que se acaba de abrir ya está guardado tal como quedó en memoria.
    const id = session.casoAbierto?.id ?? null
    if (store && id && ultimo.current.caso !== id) {
      ultimo.current = { cuerpo: JSON.stringify(borradorParaAutoguardar(store.snapshot(), new Set())), caso: id }
    }
  }, [session.casoAbierto, store])

  useEffect(() => {
    if (!store) return
    let temporizador: number | undefined

    const guardar = () => enOrden(async () => {
      const s = sesion.current
      if (s.estado !== 'activa' || !puedeGuardar(s.sesion) || store.get('carga.ejemplo')) return
      const snapshot = store.snapshot()
      const caso = abierto.current
      if (!caso && !tieneContenido(snapshot.fields)) return
      const cuerpo = JSON.stringify(borradorParaAutoguardar(snapshot, new Set()))
      // El nombre que se eligió al importar la Historia Laboral renombra el caso abierto (por ejemplo, «Borrador del …»).
      const elegido = store.get<string | undefined>('carga.nombre')?.trim()
      const renombre = caso && elegido && elegido !== caso.nombre ? elegido : undefined
      if (!renombre && cuerpo === ultimo.current.cuerpo && ultimo.current.caso === (caso?.id ?? null)) return
      if (actual.estado === 'pausado' && caso && caso.id === ultimo.current.caso) return
      cambiar({ estado: 'guardando' })
      try {
        const guardado = await s.conSesion((repo) => caso
          ? repo.casos.guardarBorrador(caso.id, { snapshot, version: versionVigente(caso.id, caso.version), nombre: renombre })
          : repo.casos.crear({ nombre: nombreDelBorrador(store), tramite: tramiteDe(ruta.current), snapshot: borradorParaAutoguardar(snapshot, new Set()) }),
        { reingresar: false })
        const siguiente = { id: guardado.id, nombre: guardado.nombre, version: guardado.version, sellos: guardado.sellos ?? caso?.sellos }
        abierto.current = siguiente
        anotarVersion(guardado.id, guardado.version)
        if (!caso && !elegido) {
          borradoresAutomaticos.add(guardado.id)
          emitirResultados()
        } else if (renombre) {
          borradoresAutomaticos.delete(guardado.id)
          emitirResultados()
        }
        sesion.current.setCasoAbierto(siguiente)
        ultimo.current = { cuerpo, caso: guardado.id }
        cambiar({ estado: 'guardado', hora: new Date() })
      } catch (error) {
        const pausa = error instanceof CasosError && ['CONFLICTO', 'SESION_VENCIDA', 'SIN_SESION', 'SUSCRIPCION_VENCIDA'].includes(error.codigo)
        cambiar({ estado: pausa ? 'pausado' : 'error', mensaje: mensajeDe(error) })
      }
    })

    const programar = () => {
      window.clearTimeout(temporizador)
      temporizador = window.setTimeout(() => void guardar(), ESPERA_AUTOGUARDADO)
    }
    const quitar = store.subscribe(programar)
    return () => {
      quitar()
      window.clearTimeout(temporizador)
    }
  }, [store])

  // Abrir otro caso, o cerrar el actual, reanuda el autoguardado.
  useEffect(() => {
    if (actual.estado === 'pausado' || actual.estado === 'error') cambiar({ estado: 'inactivo' })
  }, [session.casoAbierto?.id])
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
  emitirResultados()
  cambiar({ estado: 'inactivo' })
}
