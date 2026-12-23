import { useSyncExternalStore } from 'react'

/**
 * Qué recorrido de la guía está a la vista y en qué paso (DESIGN.md §11.18). Vive en memoria: al recargar no hay ninguno.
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

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}

export const useGuia = () => useSyncExternalStore(suscribir, () => activa, () => undefined)
