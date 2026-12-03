import { createContext, useContext } from 'react'
import type { Repositorio, Sesion } from './types'

export interface CasoAbierto {
  id: string
  nombre: string
  version: number
}

export interface SessionValue {
  estado: 'cargando' | 'sin-sesion' | 'activa'
  sesion: Sesion | null
  /** La sesión terminó porque la persona salió: el acceso se muestra sin `?volver=`. */
  salio: boolean
  ingresar(correo: string, contrasena: string): Promise<void>
  salir(): Promise<void>
  /**
   * Corre una acción que necesita sesión. Si la sesión venció, abre el diálogo de reingreso encima de la
   * pantalla, espera y reintenta una vez: el borrador en memoria no se toca (DESIGN.md §3.4).
   */
  conSesion<T>(accion: (repo: Repositorio) => Promise<T>): Promise<T>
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
  salir: async () => undefined,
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
