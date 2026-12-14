import type { FaseObra, Obra } from './tipos'

/**
 * Una línea del palacio como se dibuja en la obra: un solo tramo de la ruta, con su momento y su duración. Así cada
 * línea se traza de punta a punta con su propia luz, sin saltar de un tramo al siguiente (DESIGN.md §11.1).
 */
export interface Pieza {
  d: string
  ancho: number
  guia: boolean
  /** Desde el comienzo de la obra, en segundos. */
  inicio: number
  duracion: number
  /** En unidades del lienzo: el largo de la luz se mide contra él. */
  largo: number
  /** Solo los contornos largos (y las guías) llevan luz en la punta. */
  conLuz: boolean
  /** La fase a la que pertenece y su color (las láminas del sitio pintan cada fase por separado). */
  fase?: string
  tinta?: string
}

/** Desde este grosor, la línea es un contorno; las más finas son el rayado. */
const GROSOR_CONTORNO = 1.4
/** Ninguna línea se traza en menos tiempo: más rápido se ve como un parpadeo. */
const DURACION_MINIMA = 0.22
/** La línea más larga de cada tanda ocupa esta parte de su ventana; las demás, en proporción a su largo. */
const PARTE_DE_LA_MAS_LARGA = 0.55
/**
 * Un contorno más corto que esto no lleva luz. Con 40 eran 300 luces de tres capas, más de mil ochocientas animaciones
 * a la vez, y un equipo lento se trababa; con 120 quedan las de los contornos largos, que son las que se ven.
 */
const LARGO_CON_LUZ = 120
/**
 * Las líneas sin luz (el rayado y los detalles cortos) van de a tandas de este tamaño, seguidas, como una pasada de
 * la pluma. Pintar una pieza por línea serían más de tres mil rutas; de a 24 son unas trescientas.
 */
const LINEAS_POR_PASADA = 24

/** El largo de un tramo de polilínea (solo M, L y Z, como las genera `scripts/generar-grabados.mjs`). */
export function largoTramo(d: string) {
  let largo = 0
  let x = 0
  let y = 0
  let inicioX = 0
  let inicioY = 0
  for (const [, comando, valores] of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    const numeros = valores.trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (comando === 'Z') {
      largo += Math.hypot(inicioX - x, inicioY - y)
      x = inicioX
      y = inicioY
      continue
    }
    for (let i = 0; i + 1 < numeros.length; i += 2) {
      const [nx, ny] = [numeros[i], numeros[i + 1]]
      if (comando === 'M' && i === 0) {
        inicioX = nx
        inicioY = ny
      } else {
        largo += Math.hypot(nx - x, ny - y)
      }
      x = nx
      y = ny
    }
  }
  return largo
}

/** `pasada`: varias líneas seguidas en una sola pieza, que nunca lleva luz. */
interface Tramo { d: string; ancho: number; largo: number; pasada?: boolean }

/** `todas`: la fase pide luz en cada línea (las guías y la gloria del frontón). */
const llevaLuz = (tramo: Tramo, todas: boolean) =>
  !tramo.pasada && (todas || (tramo.ancho >= GROSOR_CONTORNO && tramo.largo >= LARGO_CON_LUZ))

/**
 * Junta las líneas sin luz que van seguidas y tienen el mismo grosor en pasadas de hasta `LINEAS_POR_PASADA`. Las que
 * llevan luz quedan solas: su luz nunca salta de una línea a otra.
 */
function pasadas(tramos: Tramo[], todas: boolean): Tramo[] {
  const unidades: Tramo[] = []
  let pasada: Tramo | undefined
  let lineas = 0
  for (const tramo of tramos) {
    if (llevaLuz(tramo, todas)) {
      pasada = undefined
      unidades.push(tramo)
      continue
    }
    if (pasada && pasada.ancho === tramo.ancho && lineas < LINEAS_POR_PASADA) {
      pasada.d += tramo.d
      pasada.largo += tramo.largo
      lineas += 1
    } else {
      pasada = { ...tramo, pasada: true }
      lineas = 1
      unidades.push(pasada)
    }
  }
  return unidades
}

/**
 * Reparte una tanda de líneas en su ventana como un frente de plumas: cada una dura en proporción a su largo (la
 * pluma va a paso parejo) y empieza cuando el frente llega a ella, en el orden del dibujo. Ninguna termina después
 * de la ventana.
 */
function agendar(lineas: Tramo[], desde: number, ventana: number, { guia = false, luz = false } = {}): Pieza[] {
  const todas = guia || luz
  const tramos = pasadas(lineas, todas)
  if (!tramos.length || ventana <= 0) return []
  const total = tramos.reduce((suma, tramo) => suma + tramo.largo, 0) || 1
  const masLargo = Math.max(...tramos.map((tramo) => tramo.largo)) || 1
  let recorrido = 0
  return tramos.map((tramo) => {
    const duracion = Math.min(ventana, Math.max(DURACION_MINIMA, (ventana * PARTE_DE_LA_MAS_LARGA * tramo.largo) / masLargo))
    const inicio = desde + (ventana - duracion) * (recorrido / total)
    recorrido += tramo.largo
    return {
      d: tramo.d,
      ancho: tramo.ancho,
      guia,
      inicio: Math.round(inicio * 1000) / 1000,
      duracion: Math.round(duracion * 1000) / 1000,
      largo: Math.round(tramo.largo),
      conLuz: llevaLuz(tramo, todas),
    }
  })
}

/**
 * Las líneas de toda la obra, en orden. En cada fase se trazan primero los contornos y, ya avanzados, el rayado
 * que los llena; una fase de un solo tipo usa toda su ventana.
 */
export function piezasDeLaObra(obra: Obra): Pieza[] {
  return obra.fases.flatMap((fase) => piezasDeLaFase(fase).map((pieza) => ({ ...pieza, fase: fase.id, tinta: fase.tinta })))
}

function piezasDeLaFase(fase: FaseObra): Pieza[] {
  const tramos = fase.trazos.flatMap(({ d, ancho }) =>
    d.split(/(?=M)/).filter(Boolean).map((tramo) => ({ d: tramo, ancho, largo: largoTramo(tramo) })))
  // Las guías y las fases con luz (la gloria) se trazan línea por línea, cada una con su cometa.
  if (fase.guia || fase.luz) return agendar(tramos, fase.inicio, fase.duracion, { guia: fase.guia, luz: fase.luz })
  // Los contornos de más grosor primero: la silueta y después los detalles.
  const contornos = tramos.filter(({ ancho }) => ancho >= GROSOR_CONTORNO).sort((a, b) => b.ancho - a.ancho)
  const rayado = tramos.filter(({ ancho }) => ancho < GROSOR_CONTORNO)
  if (!contornos.length || !rayado.length) {
    return agendar(contornos.length ? contornos : rayado, fase.inicio, fase.duracion)
  }
  return [
    ...agendar(contornos, fase.inicio, fase.duracion * 0.6),
    ...agendar(rayado, fase.inicio + fase.duracion * 0.3, fase.duracion * 0.7),
  ]
}
