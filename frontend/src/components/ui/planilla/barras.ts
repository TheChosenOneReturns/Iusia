import type { CSSProperties, MouseEvent } from 'react'
import { parsePlotNumber } from '../charts/chartUtils'

/** Qué parte del mayor es cada importe: el largo de su barra en la celda. Solo ubica, no se muestra. */
export function partesDelMayor(importes: readonly (string | undefined)[]) {
  const numeros = importes.map((importe) => Math.max(0, parsePlotNumber(importe) ?? 0))
  const mayor = Math.max(...numeros, 0)
  return numeros.map((numero) => (mayor > 0 ? numero / mayor : 0))
}

/** `entero`, de 0 a 1: hasta dónde va llena; el resto, los intereses, va rayado como en la presentación. */
export const conBarra = (parte: number | undefined, entero = 1) => ({ '--p': (parte ?? 0).toFixed(4), '--c': entero.toFixed(4) }) as CSSProperties

/** Un toque en cualquier parte del renglón abre su detalle, salvo que se esté marcando texto o tocando algo que ya hace otra cosa. */
export function abrirFila(evento: MouseEvent, abrir: () => void) {
  if ((evento.target as Element).closest('a, button, input, select, summary') || window.getSelection()?.toString()) return
  abrir()
}
