import { createContext, useCallback, useContext, useState, useSyncExternalStore, type SetStateAction } from 'react'

/**
 * Estado del caso en memoria (DESIGN.md §3.2 y §3.5): el borrador de cada pantalla, sus resultados y las etapas
 * del hilo sobreviven a la navegación. Vive solo en la memoria de la pestaña: nada va a `localStorage`, porque el
 * profesional puede estar en una computadora compartida. Con los casos guardados (§3.7) se carga desde la API.
 */

export const caseStages = ['derecho', 'carga', 'haber', 'comparacion', 'movilidad', 'liquidacion', 'entrega'] as const
export type CaseStage = (typeof caseStages)[number]

export interface StageRecord {
  /** Momento del cálculo, en ISO. */
  at: string
  /** `version_datos` de la respuesta, si la tiene. */
  versionDatos?: string
  /** Pantalla donde se ve el resultado. */
  path: string
}

export type CaseStages = Partial<Record<CaseStage, StageRecord>>

type Listener = () => void

export class CaseStore {
  private fields = new Map<string, unknown>()
  private stages: CaseStages = {}
  private listeners = new Set<Listener>()
  private version = 0
  /** Campos que siguen con el valor inicial de su pantalla: nadie los cargó. */
  private iniciales = new Set<string>()
  private generacion = 0

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getVersion = () => this.version
  getStages = () => this.stages
  /** Sube cuando el caso se reemplaza con la pantalla a la vista: hay que volver a montarla (E1-06). */
  getGeneracion = () => this.generacion
  /** Los campos que nadie tocó. Pasar por una pantalla los crea, pero no es un cambio del caso (E1-06). */
  getIniciales = (): ReadonlySet<string> => this.iniciales

  has(key: string) {
    return this.fields.has(key)
  }

  get<T>(key: string) {
    return this.fields.get(key) as T
  }

  /** Guarda el valor inicial sin avisar: es la primera lectura de un campo, no un cambio. */
  ensure<T>(key: string, initial: T) {
    if (this.fields.get(key) === undefined && initial !== undefined) {
      this.fields.set(key, initial)
      this.iniciales.add(key)
    }
    return (this.fields.has(key) ? this.fields.get(key) : initial) as T
  }

  set(key: string, value: unknown) {
    if (Object.is(this.fields.get(key), value)) return
    this.iniciales.delete(key)
    if (value === undefined) this.fields.delete(key)
    else this.fields.set(key, value)
    this.emit()
  }

  /** Escribe varios campos de una vez (por ejemplo, para cargar el wizard con el caso de ejemplo). */
  load(values: Record<string, unknown>) {
    for (const [key, value] of Object.entries(values)) {
      this.fields.set(key, value)
      this.iniciales.delete(key)
    }
    this.emit()
  }

  /**
   * Lo que se guarda de un caso: los campos de cada pantalla y las etapas, como copia. Una pantalla visitada sin
   * cargar nada (todo su grupo con los valores iniciales) no se guarda.
   */
  snapshot() {
    const grupo = (key: string) => key.split('.', 1)[0]
    const cargados = new Set([...this.fields.keys()].filter((key) => !this.iniciales.has(key)).map(grupo))
    const fields = [...this.fields].filter(([key]) => cargados.has(grupo(key)))
    return structuredClone({ fields: Object.fromEntries(fields), stages: this.stages })
  }

  /**
   * Abre un caso guardado (o vacía el caso con `{ fields: {}, stages: {} }`): reemplaza todo lo que había. Con
   * `enPantalla`, la pantalla a la vista se vuelve a montar con los datos nuevos.
   */
  restore(snapshot: { fields: Record<string, unknown>; stages: CaseStages }, { enPantalla = false } = {}) {
    const copy = structuredClone(snapshot)
    this.fields = new Map(Object.entries(copy.fields))
    this.iniciales = new Set()
    this.stages = copy.stages
    if (enPantalla) this.generacion += 1
    this.emit()
  }

  markStage(stage: CaseStage, record: StageRecord) {
    this.stages = { ...this.stages, [stage]: record }
    this.emit()
  }

  clearStages(...stages: CaseStage[]) {
    if (!stages.some((stage) => stage in this.stages)) return
    const next = { ...this.stages }
    for (const stage of stages) delete next[stage]
    this.stages = next
    this.emit()
  }

  private emit() {
    this.version += 1
    for (const listener of this.listeners) listener()
  }
}

export const CaseStoreContext = createContext<CaseStore | null>(null)

const noStore = () => () => undefined
const zero = () => 0
const noStages = () => ({}) as CaseStages

function resolve<T>(initial: T | (() => T)) {
  return typeof initial === 'function' ? (initial as () => T)() : initial
}

export function useCaseStore() {
  return useContext(CaseStoreContext)
}

/**
 * Como `useState`, pero el valor vive en el caso y sobrevive a la navegación. Sin proveedor (tests de una pantalla
 * aislada) se comporta exactamente como `useState`.
 */
export function useCaseField<T>(key: string, initial: T | (() => T)): [T, (next: SetStateAction<T>) => void] {
  const store = useCaseStore()
  const [local, setLocal] = useState(initial)
  useSyncExternalStore(store?.subscribe ?? noStore, store?.getVersion ?? zero, store?.getVersion ?? zero)
  const value = store
    ? (store.get<T>(key) !== undefined ? store.get<T>(key) : store.ensure(key, resolve(initial)))
    : local

  const set = useCallback((next: SetStateAction<T>) => {
    if (!store) {
      setLocal(next)
      return
    }
    const previous = store.get<T>(key)
    store.set(key, typeof next === 'function' ? (next as (value: T) => T)(previous) : next)
  }, [store, key])

  return [value, set]
}

/** Etapas del hilo del caso (§3.5). */
export function useCaseStages() {
  const store = useCaseStore()
  return useSyncExternalStore(store?.subscribe ?? noStore, store?.getStages ?? noStages, store?.getStages ?? noStages)
}

/** Cambia solo cuando el caso se reemplazó con la pantalla a la vista. */
export function useGeneracionDelCaso() {
  const store = useCaseStore()
  return useSyncExternalStore(store?.subscribe ?? noStore, store?.getGeneracion ?? zero, store?.getGeneracion ?? zero)
}

/** Registra que una etapa quedó hecha. Sin proveedor no hace nada. */
export function useMarkStage() {
  const store = useCaseStore()
  return useCallback((stage: CaseStage, path: string, versionDatos?: string) => {
    store?.markStage(stage, { at: new Date().toISOString(), path, versionDatos })
  }, [store])
}
