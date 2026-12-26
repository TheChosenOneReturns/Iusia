import { gestosPermitidos } from './movimiento'

/** Lo que pide ver algo que puede estar en un módulo cerrado: el tablero que lo contiene lo abre. */
export const EVENTO_MOSTRAR = 'iusia:mostrar'

const RECUERDO = 'iusia-tablero'

/** Quien prefiere leer los módulos uno debajo del otro lo elige una vez: queda recordado en el equipo, como la densidad de las tablas. */
export function prefiereTodoJunto() {
  try {
    return window.localStorage.getItem(RECUERDO) === 'todo'
  } catch {
    return false
  }
}
export function recordarTodoJunto(junto: boolean) {
  try {
    if (junto) window.localStorage.setItem(RECUERDO, 'todo')
    else window.localStorage.removeItem(RECUERDO)
  } catch {
    // Sin almacenamiento: vale para este resultado.
  }
}

/** El elemento de un ancla: el módulo (`data-anchor`) o lo que tenga ese id. */
export function buscarAncla(id: string) {
  return document.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`) ?? document.getElementById(id)
}

/** Abre el módulo donde está `id`, si hace falta, y lleva la página hasta ahí. */
export function mostrar(id: string) {
  const elemento = buscarAncla(id)
  if (!elemento) return
  elemento.dispatchEvent(new CustomEvent(EVENTO_MOSTRAR, { bubbles: true }))
  requestAnimationFrame(() => elemento.scrollIntoView?.({ block: 'start', behavior: gestosPermitidos() ? 'smooth' : 'auto' }))
}

/**
 * Cuántas columnas ocupa cada ficha para que ninguna fila quede con un hueco: van en orden y lo que sobra en una fila se reparte
 * entre las suyas. Una ficha no queda sola en la última fila si la anterior le puede prestar compañía.
 */
export function repartirFichas(pesos: readonly number[], columnas: number): number[] {
  const filas: number[][] = []
  for (const peso of pesos) {
    const ancho = Math.min(peso, columnas)
    const ultima = filas.at(-1)
    if (ultima && suma(ultima) + ancho <= columnas) ultima.push(ancho)
    else filas.push([ancho])
  }
  const [anterior, ultima] = filas.slice(-2)
  if (ultima && ultima.length === 1 && anterior.length > 2) {
    const prestada = anterior.at(-1)!
    if (prestada + ultima[0] <= columnas) ultima.unshift(anterior.pop()!)
  }
  return filas.flatMap((fila) => {
    for (let i = 0; suma(fila) < columnas; i = (i + 1) % fila.length) fila[i] += 1
    return fila
  })
}
const suma = (fila: readonly number[]) => fila.reduce((total, ancho) => total + ancho, 0)

const LLEGA = 'cubic-bezier(0.16, 1, 0.3, 1)'

export interface Medidas { fichas: Map<string, DOMRect>; elegida?: string }

export function medirFichas(raiz: HTMLElement, elegida?: string): Medidas {
  return { elegida, fichas: new Map([...raiz.querySelectorAll<HTMLElement>(':scope > .tablero-barra .ficha')].map((ficha) => [ficha.dataset.ficha!, ficha.getBoundingClientRect()])) }
}

/** La ficha crece hasta ser el módulo y las demás vuelan a la tira; al volver, hacen el camino inverso. */
export function volar(raiz: HTMLElement, antes: Medidas, ahora: string | undefined, sentido: number) {
  const panel = ahora && raiz.querySelector<HTMLElement>(`:scope > .tablero-escena > [data-panel="${CSS.escape(ahora)}"]`)
  const deLaTira = Boolean(antes.elegida)
  if (panel && deLaTira) {
    panel.animate([{ opacity: 0, translate: `${sentido * 2.25}rem 0` }, { opacity: 1, translate: '0 0' }], { duration: 340, easing: LLEGA })
    return
  }
  raiz.querySelectorAll<HTMLElement>(':scope > .tablero-barra .ficha').forEach((ficha, i) => {
    const a = antes.fichas.get(ficha.dataset.ficha!)
    if (!a) return
    const b = ficha.getBoundingClientRect()
    const [x, y] = [a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2]
    ficha.animate([{ opacity: 0, translate: `${x}px ${y}px`, scale: panel ? 1.25 : 0.7 }, { opacity: 1, translate: '0 0', scale: 1 }],
      { duration: 460, delay: i * 16, easing: LLEGA, fill: 'backwards' })
  })
  const desde = ahora && antes.fichas.get(ahora)
  if (!panel || !desde) return
  const hasta = panel.getBoundingClientRect()
  const margen = [desde.top - hasta.top, hasta.right - desde.right, hasta.bottom - desde.bottom, desde.left - hasta.left].map((v) => `${Math.max(0, v).toFixed(0)}px`).join(' ')
  panel.animate([{ clipPath: `inset(${margen} round 20px)`, opacity: 0.35 }, { opacity: 1, offset: 0.35 }, { clipPath: 'inset(0 round 20px)', opacity: 1 }], { duration: 480, easing: LLEGA })
  for (const hijo of panel.children) hijo.animate([{ opacity: 0, translate: '0 1rem' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: 90, easing: LLEGA, fill: 'backwards' })
}
