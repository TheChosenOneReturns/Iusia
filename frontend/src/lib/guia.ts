import { useSyncExternalStore } from 'react'

/**
 * Qué recorrido de la guía está a la vista y en qué paso (DESIGN.md §11.20). Vive en memoria: al recargar no hay ninguno.
 * El dibujo y los textos viajan aparte (`features/guia/`): acá queda solo lo que el marco necesita para saber si abrirla.
 */
export interface GuiaActiva { recorrido: string; paso: number }

let activa: GuiaActiva | undefined
const oyentes = new Set<() => void>()

function poner(nueva: GuiaActiva | undefined) {
  activa = nueva
  oyentes.forEach((avisar) => avisar())
}

export const empezarGuia = (recorrido: string) => poner({ recorrido, paso: 0 })
export const irAlPaso = (paso: number) => { if (activa) poner({ ...activa, paso }) }
export const cerrarGuia = () => { if (activa) poner(undefined) }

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
  try {
    localStorage.setItem(CLAVE_VISTOS, JSON.stringify([...new Set([...recorridosVistos(), recorrido])]))
  } catch { /* sin almacenamiento, la guía funciona igual */ }
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}

export const useGuia = () => useSyncExternalStore(suscribir, () => activa, () => undefined)
