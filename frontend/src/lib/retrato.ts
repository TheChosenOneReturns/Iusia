import { useSyncExternalStore } from 'react'

/**
 * El retrato de la persona (DESIGN.md §3.3.3): uno de los seis bustos grabados de src/assets/grabados/ o sus iniciales.
 *
 * - Sin elección, a cada persona le toca siempre el mismo retrato, según su id.
 * - Lo que elige en Cuenta › Perfil se recuerda en este equipo, por cuenta. Es una preferencia de pantalla, como el
 *   tema: no viaja al servidor ni lleva datos del caso.
 */

export type Retrato = 1 | 2 | 3 | 4 | 5 | 6 | 'iniciales'

export const retratos: { valor: Retrato; etiqueta: string }[] = [
  { valor: 1, etiqueta: 'Pelo corto y corbata' },
  { valor: 2, etiqueta: 'Pelo largo y blusa' },
  { valor: 3, etiqueta: 'Rodete y corbata' },
  { valor: 4, etiqueta: 'Rulos y suéter' },
  { valor: 5, etiqueta: 'Carré y blusa' },
  { valor: 6, etiqueta: 'Anteojos y suéter' },
  { valor: 'iniciales', etiqueta: 'Tus iniciales' },
]

const EVENTO = 'iusia-retrato'
const clave = (id: string) => `iusia-retrato:${id}`

/** El retrato que le toca a una persona que no eligió: siempre el mismo para el mismo id. */
export function retratoPorDefecto(semilla: string): Retrato {
  let h = 0
  for (const c of semilla) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return ((h % 6) + 1) as Retrato
}

function interpretar(valor: string | null): Retrato | null {
  if (valor === 'iniciales') return 'iniciales'
  const n = Number(valor)
  return Number.isInteger(n) && n >= 1 && n <= 6 ? (n as Retrato) : null
}

export function setRetrato(id: string, valor: Retrato) {
  try {
    localStorage.setItem(clave(id), String(valor))
  } catch {
    // Sin almacenamiento, la elección dura lo que la pestaña.
  }
  window.dispatchEvent(new Event(EVENTO))
}

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener('storage', avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener('storage', avisar)
  }
}

/** El retrato de quien usa Iusia en este equipo: el que eligió o, si no eligió, el que le toca por su id. */
export function useMiRetrato(id: string): Retrato {
  const guardado = useSyncExternalStore(suscribir, () => {
    try {
      return localStorage.getItem(clave(id))
    } catch {
      return null
    }
  }, () => null)
  return interpretar(guardado) ?? retratoPorDefecto(id)
}
