import type { Lectura } from '../../lib/documentos/useLectura'
import type { ProcedenciaCobro } from '../liquidacion/procedenciaCobros'
import { encabezadoDeMes, leerRenglones } from './leerRenglones'
import { borradorDe, type HaberCobrado, type MesCargado, type ReciboDraft } from './reciboDraft'

export interface ReciboParaRevisar {
  inicial: ReciboDraft
  lectura?: Lectura
  avisos: string[]
}

export interface DocumentoDelLote extends ReciboParaRevisar {
  archivo: number
  pagina: number
  duplicadoDe?: number
}

export interface CobroConfirmado {
  cobrado: HaberCobrado
  origen: ProcedenciaCobro
}

export function prepararRecibo(lectura: Lectura): ReciboParaRevisar {
  const leido = leerRenglones(lectura.lineas)
  const ocr = lectura.lineas.some(({ origen }) => origen === 'ocr')
  return {
    inicial: borradorDe(leido),
    lectura: lectura.paginas.length ? lectura : undefined,
    avisos: [...new Set([
      ...leido.avisos, ...lectura.problemas,
      ...(ocr && leido.conceptos.length ? ['Se leyó de una imagen: comparalo con el original, dígito por dígito.'] : []),
    ])],
  }
}

/** Separa por encabezado, nunca por cada página ni por fechas de pago. El visor usa páginas relativas
 * al tramo y cada página conserva su número en el PDF para abrir el original. */
function separarArchivo(lectura: Lectura, archivo: number): DocumentoDelLote[] {
  const { lineas, paginas, problemas } = lectura
  const cortes = [0]
  let mes: string | undefined
  let inicioPagina = 0
  let ultimoEncabezado = -1
  for (const [i, linea] of lineas.entries()) {
    if (lineas[i - 1]?.page !== linea.page) inicioPagina = i
    const periodo = encabezadoDeMes(linea.text)
    if (!periodo) continue
    const inicio = cortes.at(-1)!
    if (i > inicio) {
      // Una hoja puede contener dos talones. Si ya empezó uno en esta página, no volver atrás.
      const corte = inicioPagina > inicio && ultimoEncabezado < inicioPagina ? inicioPagina : i
      const previo = leerRenglones(lineas.slice(inicio, corte))
      if (previo.neto || (mes && mes !== periodo) || (previo.conceptos.length && !mes && inicioPagina > inicio)) {
        cortes.push(corte)
      }
    }
    mes = periodo
    ultimoEncabezado = i
  }
  return cortes.map((inicio, i) => {
    const tramo = lineas.slice(inicio, cortes[i + 1])
    const pagina = i === 0 ? 1 : tramo[0].page
    const fin = i === cortes.length - 1 ? paginas.length : tramo.at(-1)!.page
    const revision = prepararRecibo({
      lineas: tramo.map((linea) => ({ ...linea, page: linea.page - pagina + 1 })),
      paginas: paginas.slice(pagina - 1, fin),
      problemas,
    })
    return { ...revision, archivo, pagina }
  })
}

export function prepararLote(lecturas: Lectura[]): DocumentoDelLote[] {
  const documentos = lecturas.flatMap((lectura, i) => separarArchivo(lectura, i + 1))
  // Es una advertencia. Dos lecturas iguales no prueban que sea el mismo documento.
  const vistos = new Map<string, number>()
  for (const [i, documento] of documentos.entries()) {
    const { periodo, filas, neto } = documento.inicial
    if (!periodo || !filas.some(({ monto }) => monto)) continue
    const clave = JSON.stringify([periodo, neto, filas.map(({ codigo, descripcion, monto, signo }) => [codigo, descripcion, monto, signo])])
    const anterior = vistos.get(clave)
    if (anterior === undefined) vistos.set(clave, i + 1)
    else documento.duplicadoDe = anterior
  }
  return documentos
}

export type Decision = CobroConfirmado | 'omitido' | undefined

export function confirmados(decisiones: Decision[]): CobroConfirmado[] {
  return decisiones.filter((d): d is CobroConfirmado => Boolean(d && d !== 'omitido'))
}

/** El último reemplazo explícito sustituye la propuesta previa antes de tocar el caso. */
export function decidir(decisiones: Decision[], indice: number, cambio: Decision): Decision[] {
  return decisiones.map((anterior, i) => {
    if (i === indice) return cambio
    if (cambio && cambio !== 'omitido' && anterior && anterior !== 'omitido'
      && cambio.cobrado.periodo === anterior.cobrado.periodo) return 'omitido'
    return anterior
  })
}

export function cobrosPrevistos(existentes: readonly MesCargado[], elegidos: CobroConfirmado[]) {
  const meses = new Set(elegidos.map(({ cobrado }) => cobrado.periodo))
  return [...existentes.filter(({ periodo }) => !meses.has(periodo)), ...elegidos.map(({ cobrado }) => cobrado)]
}
