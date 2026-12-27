import { createContext, useContext } from 'react'
import type { SellosDelCaso } from './resultados'
import type { ClienteCitado, PermisosCaso, Repositorio, Sesion } from './types'

export interface CasoAbierto {
  id: string
  nombre: string
  version: number
  cliente?: ClienteCitado | null
  /** Las constancias de cada etapa guardada, para imprimir sus códigos en el expediente (T-58). */
  sellos?: SellosDelCaso
  /** Quién lo lleva, si es reservado y qué puede hacer con él la persona de la sesión (T-202). */
  responsable?: string
  reservado?: boolean
  permisos?: PermisosCaso
}

/** El caso se ve pero no se puede cambiar: lo de la pantalla solo se guarda en una copia (E4-02). */
export function soloLectura(caso: Pick<CasoAbierto, 'permisos'> | null | undefined) {
  return caso?.permisos?.editar === false
}

/** Para imprimir: de quién es el caso y cuál es. Si se llaman igual, una sola vez. */
export function nombreCompleto(caso: CasoAbierto | null | undefined) {
  const cliente = caso?.cliente?.nombre
  return cliente && cliente !== caso.nombre ? `${cliente} · ${caso.nombre}` : caso?.nombre
}

export interface SessionValue {
  estado: 'cargando' | 'sin-sesion' | 'activa'
  sesion: Sesion | null
  /** La sesión terminó porque la persona salió: el acceso se muestra sin `?volver=`. */
  salio: boolean
  ingresar(correo: string, contrasena: string): Promise<void>
  /**
   * «Continuar con Google» (T-88). Con el backend, el navegador se va a Google y vuelve a `volver`: la promesa no se
   * resuelve. Con el mock, abre la sesión de la cuenta ficticia y resuelve.
   */
  ingresarConGoogle(volver: string): Promise<void>
  /** Si el servidor tiene el ingreso con Google configurado; `undefined` mientras se averigua. */
  google: boolean | undefined
  /** Cierra la sesión en el servidor. Con `alCerrar`, quien llama decide cuándo termina en la pantalla (la transición). */
  salir(alCerrar?: (terminar: () => void) => void): Promise<void>
  /** Toma una sesión que ya abrió el servidor: al verificar el correo o al aceptar una invitación. */
  establecer(sesion: Sesion): void
  /** Vuelve a pedir la sesión, por ejemplo después de cambiar el nombre de la cuenta o del estudio. */
  refrescar(): Promise<void>
  /** La cuenta se dio de baja: queda sin sesión, como al salir. */
  terminar(): void
  /**
   * Corre una acción que necesita sesión. Si la sesión venció o se cerró en otra pestaña, abre el diálogo de
   * reingreso encima de la pantalla, espera y reintenta una vez: el borrador en memoria no se toca (DESIGN.md §3.4).
   * También con `REINGRESO_REQUERIDO`: una cuenta sin contraseña confirma que es ella volviendo a ingresar con Google.
   * Con `reingresar: false` no abre el diálogo y deja pasar el error: lo usa el autoguardado, que no interrumpe.
   */
  conSesion<T>(accion: (repo: Repositorio) => Promise<T>, opciones?: { reingresar?: boolean }): Promise<T>
  casoAbierto: CasoAbierto | null
  setCasoAbierto(caso: CasoAbierto | null): void
  privado: boolean
  setPrivado(privado: boolean): void
  /** Solo con el mock: vence la sesión para probar el reingreso. */
  vencer?: () => void
}

const sinProveedor: SessionValue = {
  estado: 'sin-sesion',
  sesion: null,
  salio: false,
  ingresar: () => Promise.reject(new Error('Sin proveedor de sesión.')),
  ingresarConGoogle: () => Promise.reject(new Error('Sin proveedor de sesión.')),
  google: false,
  salir: async () => undefined,
  establecer: () => undefined,
  refrescar: async () => undefined,
  terminar: () => undefined,
  conSesion: () => Promise.reject(new Error('Sin proveedor de sesión.')),
  casoAbierto: null,
  setCasoAbierto: () => undefined,
  privado: false,
  setPrivado: () => undefined,
}

export const SessionContext = createContext<SessionValue>(sinProveedor)

/** Sesión de Iusia. Sin proveedor (tests de una pantalla aislada), cada pantalla se comporta como sin sesión. */
export function useSession() {
  return useContext(SessionContext)
}
