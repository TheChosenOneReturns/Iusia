import type { CaseStore } from '../../lib/caso/caseStore'
import { firmaEstable } from '../../lib/casos/contenido'
import { separar } from '../../lib/casos/resultados'

/** Sin I, L, O ni U: se dictan y se copian a mano sin confundirlas. */
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** Un resumen de 53 bits del texto (cyrb53). Identifica; no protege: para eso está la constancia sellada. */
function resumir(texto: string) {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 4294967296 * (2097151 & b) + (a >>> 0)
}

export function codigoDe(valor: unknown) {
  let resto = resumir(firmaEstable(valor))
  let codigo = ''
  for (let i = 0; i < 8; i++) {
    codigo += LETRAS[resto % 32]
    resto = Math.floor(resto / 32)
  }
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`
}

/**
 * La versión del cálculo que se entrega (E3-07): sale de cada solicitud y su resultado. El resumen del cliente y el
 * expediente técnico llevan la misma, y vuelve a ser la misma al reabrir el caso si nada se recalculó. La
 * recomendación que escribe el estudio no la cambia.
 */
export function versionDelCalculo(store: CaseStore | null) {
  if (!store) return undefined
  const comparativo = store.has('comparativo.resultado')
    ? { solicitud: store.get('comparativo.solicitud'), resultado: store.get('comparativo.resultado') }
    : undefined
  return codigoDe([separar(store.snapshot()).resultados, comparativo])
}
