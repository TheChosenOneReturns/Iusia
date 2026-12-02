import type { CaseStages } from '../caso/caseStore'

/**
 * Sesión, estudios y casos guardados con la forma de `docs/propuesta-contrato-casos-v1.md`. No es el contrato:
 * cuando la sesión de backend lo publique en `contracts/`, gana el contrato y se corrige esto (DESIGN.md §3.7).
 */

export type Rol = 'titular' | 'integrante'

export interface Usuario {
  id: string
  nombre: string
  correo: string
}

export interface Sesion {
  usuario: Usuario
  estudio: { id: string; nombre: string; integrantes: number }
  rol: Rol
  suscripcion: { estado: 'prueba' | 'activa' | 'vencida' | 'cancelada'; vence: string }
  vence: string
}

export type Tramite = 'jubilacion_ordinaria' | 'retiro_invalidez' | 'pension' | 'movilidad' | 'liquidacion'

/** Lo que el caso guarda del estado en memoria: los campos de cada pantalla y las etapas del hilo. */
export interface CaseSnapshot {
  fields: Record<string, unknown>
  stages: CaseStages
}

export interface CasoResumen {
  id: string
  nombre: string
  tramite: Tramite
  responsable: { id: string; nombre: string }
  /** Versión de datos de cada resultado guardado. El estado «desactualizado» sale de compararlas con /v1/salud. */
  versiones: string[]
  archivado: boolean
  version: number
  creado: string
  modificado: string
  snapshot: CaseSnapshot
}

export type Caso = CasoResumen

export type CasosErrorCode =
  | 'SIN_SESION'
  | 'SESION_VENCIDA'
  | 'CREDENCIALES_INVALIDAS'
  | 'CUENTA_EXISTENTE'
  | 'NO_ENCONTRADO'
  | 'CONFLICTO'
  | 'NO_DISPONIBLE'

export class CasosError extends Error {
  constructor(readonly codigo: CasosErrorCode, mensaje: string) {
    super(mensaje)
  }
}

export interface Repositorio {
  sesion: {
    ingresar(correo: string, contrasena: string): Promise<Sesion>
    actual(): Promise<Sesion | null>
    salir(): Promise<void>
    crearCuenta(datos: { nombre: string; correo: string; contrasena: string }): Promise<void>
    recuperar(correo: string): Promise<void>
    /** Solo el mock: vence la sesión para probar el reingreso sin pérdida. */
    vencer?(): void
  }
  casos: {
    listar(): Promise<CasoResumen[]>
    obtener(id: string): Promise<Caso>
    crear(datos: { nombre: string; tramite: Tramite; snapshot: CaseSnapshot }): Promise<Caso>
    guardar(id: string, datos: { snapshot: CaseSnapshot; version: number }): Promise<Caso>
    archivar(id: string, archivado: boolean): Promise<void>
    integrantes(): Promise<(Usuario & { rol: Rol })[]>
  }
}

/** Versiones de datos de los resultados guardados en un snapshot. */
export function snapshotVersions(snapshot: CaseSnapshot) {
  return [...new Set(Object.values(snapshot.stages).flatMap((stage) => stage?.versionDatos ? [stage.versionDatos] : []))]
}

/**
 * Estado del caso para la lista y la portada. Con el backend real lo informa la API; con el mock se compara la
 * versión de cada resultado con la de /v1/salud. Es una comparación de texto (`AAAA-MM`), no un cálculo.
 */
export function caseState(caso: Pick<CasoResumen, 'versiones'>, vigente?: string) {
  if (caso.versiones.length === 0) return 'borrador' as const
  if (vigente && caso.versiones.some((version) => version < vigente)) return 'desactualizado' as const
  return 'calculado' as const
}
