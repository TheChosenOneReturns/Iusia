import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { alPedirCuenta } from '../../api/client'
import { ReauthDialog } from '../../routes'
import { useCaseStore } from '../caso/caseStore'
import { crearRepositorio, casosModo } from '.'
import { olvidarGuia } from '../guia'
import { RUTA_VENTANA_GOOGLE } from './google'
import type { Motivo } from './ReauthDialog'
import { CasosError, type Repositorio, type Sesion } from './types'
import { SessionContext, type CasoAbierto, type SessionValue } from './session'

type Pendiente = { resolve: () => void; reject: (error: unknown) => void; motivo: Motivo }

/**
 * Sesión, estudio y caso abierto (DESIGN.md §3.4 y §3.7). El repositorio se carga recién al montar. La plataforma
 * exige cuenta: sin sesión, `RequireSession` lleva al acceso.
 */
export function SessionProvider({ children, repositorio }: { children: ReactNode; repositorio?: Repositorio }) {
  const store = useCaseStore()
  const [repo, setRepo] = useState<Repositorio | null>(repositorio ?? null)
  const [estado, setEstado] = useState<SessionValue['estado']>('cargando')
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [casoAbierto, setCasoAbierto] = useState<CasoAbierto | null>(null)
  const [privado, setPrivado] = useState(false)
  const [salio, setSalio] = useState(false)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [google, setGoogle] = useState<boolean | undefined>(undefined)
  const repoPromise = useRef<Promise<Repositorio> | null>(null)

  const obtenerRepo = useCallback(() => {
    if (repo) return Promise.resolve(repo)
    repoPromise.current ??= crearRepositorio().then((created) => {
      setRepo(created)
      return created
    })
    return repoPromise.current
  }, [repo])

  /**
   * Sube con cada cambio de sesión hecho acá (ingresar, verificar, aceptar una invitación, salir). La consulta del
   * arranque se descarta si llega después de uno: al abrir `/verificar#token=…` con otra cookie, la verificación
   * puede responder antes que esa consulta, que traería la sesión anterior.
   */
  const generacion = useRef(0)

  useEffect(() => {
    let active = true
    const inicio = generacion.current
    void obtenerRepo().then((created) => created.sesion.actual()).then((actual) => {
      if (!active || generacion.current !== inicio) return
      cuenta.current = actual?.usuario.id ?? null
      setSesion(actual)
      setEstado(actual ? 'activa' : 'sin-sesion')
    }).catch(() => {
      if (active && generacion.current === inicio) setEstado('sin-sesion')
    })
    return () => {
      active = false
    }
  }, [obtenerRepo])

  // Si el servidor tiene Google, se sabe antes de llegar al acceso: el botón aparece sin correr nada.
  useEffect(() => {
    let active = true
    void obtenerRepo().then((created) => created.google.disponible()).then(
      (disponible) => { if (active) setGoogle(disponible) },
      () => { if (active) setGoogle(false) },
    )
    return () => {
      active = false
    }
  }, [obtenerRepo])

  /** El caso en memoria es de la cuenta que lo abrió: la siguiente no lo ve ni lo guarda en su estudio (E1-06). */
  const cerrarCaso = useCallback(() => {
    olvidarGuia()
    store?.restore({ fields: {}, stages: {} })
    setCasoAbierto(null)
  }, [store])

  const cuenta = useRef<string | null>(null)
  const establecer = useCallback((nueva: Sesion) => {
    generacion.current += 1
    if (cuenta.current && cuenta.current !== nueva.usuario.id) cerrarCaso()
    cuenta.current = nueva.usuario.id
    setSesion(nueva)
    setSalio(false)
    setEstado('activa')
  }, [cerrarCaso])

  const ingresar = useCallback(async (correo: string, contrasena: string) => {
    const created = await obtenerRepo()
    establecer(await created.sesion.ingresar(correo, contrasena))
  }, [obtenerRepo, establecer])

  const ingresarConGoogle = useCallback(async (volver: string) => {
    const created = await obtenerRepo()
    establecer(await created.google.ingresar({ volver }))
  }, [obtenerRepo, establecer])

  const terminar = useCallback(() => {
    generacion.current += 1
    setSesion(null)
    cerrarCaso()
    setSalio(true)
    setEstado('sin-sesion')
  }, [cerrarCaso])

  const salir = useCallback(async (alCerrar?: (terminar: () => void) => void) => {
    const created = await obtenerRepo()
    await created.sesion.salir()
    if (alCerrar) alCerrar(terminar)
    else terminar()
  }, [obtenerRepo, terminar])

  const refrescar = useCallback(async () => {
    const created = await obtenerRepo()
    const actual = await created.sesion.actual()
    if (actual) establecer(actual)
  }, [obtenerRepo, establecer])

  // Con una sesión en curso, `SIN_SESION` también es reingresar: salir en otra pestaña borra la cookie.
  const tenia = useRef(false)
  useEffect(() => {
    tenia.current = sesion !== null
  }, [sesion])
  /** Lo que venza mientras el diálogo está abierto espera al mismo ingreso, y todo sigue junto. */
  const reingreso = useRef<Promise<void> | null>(null)
  const pedirReingreso = useCallback((motivo: Motivo) => {
    reingreso.current ??= new Promise<void>((resolve, reject) => setPendiente({ resolve, reject, motivo }))
      .finally(() => { reingreso.current = null })
    return reingreso.current
  }, [])
  // En la demostración no: sus cuentas no existen en el servidor.
  const conCuentas = casosModo === 'api' || Boolean(repositorio)
  useEffect(() => {
    if (!conCuentas) return
    alPedirCuenta(async () => tenia.current && pedirReingreso('vencida').then(() => true, () => false))
    return () => alPedirCuenta(null)
  }, [conCuentas, pedirReingreso])
  const conSesion = useCallback(async <T,>(accion: (repo: Repositorio) => Promise<T>, opciones?: { reingresar?: boolean }): Promise<T> => {
    const created = await obtenerRepo()
    try {
      return await accion(created)
    } catch (error) {
      const confirmar = error instanceof CasosError && error.codigo === 'REINGRESO_REQUERIDO'
      const reingresar = opciones?.reingresar !== false && error instanceof CasosError
        && (error.codigo === 'SESION_VENCIDA' || (error.codigo === 'SIN_SESION' && tenia.current) || confirmar)
      if (!reingresar) throw error
      await pedirReingreso(confirmar ? 'confirmar' : 'vencida')
      return accion(created)
    }
  }, [obtenerRepo, pedirReingreso])

  const value = useMemo<SessionValue>(() => ({
    estado, sesion, salio, ingresar, ingresarConGoogle, google, salir, establecer, refrescar, terminar, conSesion, casoAbierto, setCasoAbierto, privado, setPrivado,
    vencer: casosModo === 'mock' || repositorio ? () => repo?.sesion.vencer?.() : undefined,
  }), [estado, sesion, salio, ingresar, ingresarConGoogle, google, salir, establecer, refrescar, terminar, conSesion, casoAbierto, privado, repo, repositorio])

  return (
    <SessionContext value={value}>
      {children}
      {pendiente && sesion && (
        <Suspense fallback={null}><ReauthDialog
          sesion={sesion}
          motivo={pendiente.motivo}
          onGoogle={async (cancelar) => {
            try {
              const created = await obtenerRepo()
              const nueva = await created.google.ingresar({ volver: RUTA_VENTANA_GOOGLE, correo: sesion.usuario.correo, ventana: true, cancelar })
              // Con otra cuenta no se sigue: lo de la pantalla es de la primera y no puede guardarse en otro estudio.
              if (nueva.usuario.id !== sesion.usuario.id) {
                await created.sesion.salir()
                return `Elegiste ${nueva.usuario.correo}, que es otra cuenta. Volvé a intentar con ${sesion.usuario.correo}: lo que cargaste sigue acá.`
              }
              establecer(nueva)
              pendiente.resolve()
              setPendiente(null)
              return null
            } catch (error) {
              if (cancelar.aborted) return null
              return error instanceof Error ? error.message : 'No pudimos ingresar con Google.'
            }
          }}
          onCancel={() => {
            pendiente.reject(new CasosError('SESION_VENCIDA', 'La acción quedó sin hacer: volvé a ingresar para guardarla.'))
            setPendiente(null)
          }}
          onSubmit={async (contrasena) => {
            try {
              await ingresar(sesion.usuario.correo, contrasena)
              pendiente.resolve()
              setPendiente(null)
              return null
            } catch (error) {
              return error instanceof Error ? error.message : 'No pudimos ingresar.'
            }
          }}
        /></Suspense>
      )}
    </SessionContext>
  )
}
