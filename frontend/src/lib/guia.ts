import { useSyncExternalStore } from 'react'
import type { CaseStore } from './caso/caseStore'

/**
 * Qué recorrido de la guía está a la vista y en qué paso (DESIGN.md §11.20). Vive en memoria: al recargar no hay ninguno.
 * El dibujo y los textos viajan aparte (`features/guia/`): acá queda solo lo que el marco necesita para saber si abrirla.
 */
export interface GuiaActiva { recorrido: string; paso: number }

let activa: GuiaActiva | undefined
/** El recorrido que se cerró antes de terminar, para ofrecer seguirlo. */
let dejada: GuiaActiva | undefined
/**
 * Lo que había en pantallas que no se guardan solas (una liquidación a medio cargar, una calculadora): no es un caso
 * todavía, así que nadie pregunta por él. Se aparta mientras dura el ejemplo y vuelve al terminar. Solo en memoria.
 */
let apartado: ReturnType<CaseStore['snapshot']> | undefined
const oyentes = new Set<() => void>()

function poner(nueva: GuiaActiva | undefined) {
  activa = nueva
  oyentes.forEach((avisar) => avisar())
}

export function empezarGuia(recorrido: string, paso = 0) {
  dejada = undefined
  poner({ recorrido, paso })
}
export const irAlPaso = (paso: number) => { if (activa) poner({ ...activa, paso }) }
export function cerrarGuia() {
  if (!activa) return
  dejada = activa
  poner(undefined)
}
export const apartar = (loPropio: ReturnType<CaseStore['snapshot']>) => { apartado = loPropio }
export function tomarLoApartado() {
  const mio = apartado
  apartado = undefined
  return mio
}
/** Al cerrar el caso de una cuenta no queda nada de la guía: lo apartado era de esa persona. */
export function olvidarGuia() {
  dejada = undefined
  apartado = undefined
  if (activa) poner(undefined)
}
/** En qué paso se dejó un recorrido. `undefined` si no se empezó o si ya se terminó. */
export const dondeQuedo = (recorrido: string) => dejada?.recorrido === recorrido && dejada.paso > 0 ? dejada.paso : undefined

/** Los recorridos que esta persona ya terminó, para marcarlos en la guía. Es una preferencia: no guarda nada del caso. */
const CLAVE_VISTOS = 'iusia-guia-vistos'

export function recorridosVistos(): readonly string[] {
  try {
    const vistos: unknown = JSON.parse(localStorage.getItem(CLAVE_VISTOS) ?? '[]')
    return Array.isArray(vistos) ? vistos.filter((clave) => typeof clave === 'string') : []
  } catch {
    return []
  }
}

export function marcarVisto(recorrido: string) {
  dejada = undefined
  try {
    localStorage.setItem(CLAVE_VISTOS, JSON.stringify([...new Set([...recorridosVistos(), recorrido])]))
  } catch { /* sin almacenamiento, la guía funciona igual */ }
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}

export const useGuia = () => useSyncExternalStore(suscribir, () => activa, () => undefined)
