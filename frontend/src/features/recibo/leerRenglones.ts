import type { DocumentLine } from '../../lib/documentos/tipos'

/**
 * Convierte los renglones de un recibo de ANSES en conceptos para revisar (E2-02). Solo transcribe: no suma ni decide
 * adónde va cada uno, que lo dice la API. No hay un formato oficial publicado, así que acepta las tres maneras de
 * mostrar un descuento: en otra columna, en otra sección o con el signo menos.
 *
 * El nombre, el CUIL, el número de beneficio y los totales no son conceptos: quedan en la pantalla y no viajan.
 */

export type Signo = 'suma' | 'resta'

export interface RenglonLeido {
  codigo?: string
  descripcion: string
  /** Como lo pide la API: «1500000.00», sin signo. */
  monto: string
  signo: Signo
  page: number
  /** Lugar en la lectura, para mostrarlo en el original. */
  lineas: number[]
  /** Por qué conviene mirarlo con más cuidado. */
  aviso?: string
}

export interface DatoLeido {
  valor: string
  page: number
  lineas: number[]
}

export interface ReciboLeido {
  periodo?: DatoLeido
  neto?: DatoLeido
  conceptos: RenglonLeido[]
  avisos: string[]
}

const IMPORTE = /(-\s?)?\$?\s?(-\s?)?(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?!\d)(\s?-(?=\s|$))?/g
const ROTULO_PERSONAL = /\b(cuil|cuit|dni|documento|beneficio|prestacion n|expediente|cbu|cuenta|caja de ahorro|domicilio|banco|sucursal|apellido|nombre|titular|apoderado|telefono|correo|fecha|vencimiento|vigencia|base imponible|haber minimo garantizado|haber maximo vigente)\b/
const NETO = /\b(neto|liquido|a cobrar|a percibir|total cobrado)\b/
const TOTAL = /^(sub ?)?total(es)?\b|\bbruto\b|^haberes$|^descuentos$|^sumas? (haberes|descuentos)\b/
const COBROS = /\b(haber(es)?|cobros?|ingresos|remuneraciones|creditos)\b/
const DESCUENTOS = /\b(descuentos?|deducciones|retenciones|debitos)\b/
/** Los conceptos que ANSES define como descuentos, por si el recibo no marca el signo de otra manera. */
const RESTA = /^desc\b|\bdescuento\b|\bobra social\b|\binssjp\b|\bpami\b|\bcreditos? anses\b|\bmoratoria\b|\bganancias\b|\bmutual\b|\bcuota\b|\bembargo\b|\bprestamos?\b|\b24463\b.*\bart\w*? ?9\b/

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export const simplificar = (texto: string) => texto
  .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/(\d)\.(?=\d)/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim()

/** Los períodos de un renglón. Una fecha con día no es un período. */
function periodosDe(texto: string): string[] {
  const plano = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const encontrados: string[] = []
  for (const [, mes, anio] of plano.matchAll(/(?<![\d/-])(0?[1-9]|1[0-2])\s?[/-]\s?(20\d{2})(?![\d/-])/g)) encontrados.push(`${anio}-${mes.padStart(2, '0')}`)
  for (const [, anio, mes] of plano.matchAll(/(?<![\d/-])(20\d{2})\s?[/-]\s?(0[1-9]|1[0-2])(?![\d/-])/g)) encontrados.push(`${anio}-${mes}`)
  for (const [, nombre, anio] of plano.matchAll(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)\s+(?:de[l]?\s+)?(20\d{2})\b/g)) {
    encontrados.push(`${anio}-${String(MESES.indexOf(nombre === 'setiembre' ? 'septiembre' : nombre) + 1).padStart(2, '0')}`)
  }
  if (/\b(mensual|periodo)\b/.test(plano)) {
    for (const [, anio, mes] of plano.matchAll(/(?<!\d)(20\d{2})(0[1-9]|1[0-2])(?!\d)/g)) encontrados.push(`${anio}-${mes}`)
  }
  return encontrados
}

const ROTULO_PERIODO = /\b(mensual|periodo|mes|liquidacion|haberes de)\b/

/** Para separar recibos no alcanza una fecha suelta ni el período de un concepto retroactivo. */
export function encabezadoDeMes(texto: string) {
  if (!ROTULO_PERIODO.test(simplificar(texto)) || pares(texto).length) return undefined
  return periodosDe(texto)[0]
}

interface Par { rotulo: string; importes: { valor: string; menos: boolean }[] }

/** Separa un renglón en pares de texto e importes: un recibo a dos columnas trae dos conceptos por renglón. */
function pares(texto: string): Par[] {
  const salida: Par[] = []
  let desde = 0
  for (const match of texto.matchAll(IMPORTE)) {
    const rotulo = texto.slice(desde, match.index).trim()
    const importe = { valor: `${match[3].replace(/\./g, '')}.${match[4]}`, menos: Boolean(match[1] || match[2] || match[5]) }
    if (/\p{L}{2}/u.test(rotulo) || salida.length === 0) salida.push({ rotulo, importes: [importe] })
    else salida.at(-1)!.importes.push(importe)
    desde = match.index + match[0].length
  }
  return salida
}

const esCero = (valor: string) => !/[1-9]/.test(valor)

function separarCodigo(rotulo: string): { codigo?: string; descripcion: string } {
  const limpio = rotulo.replace(/[.·_]{3,}/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:;|*-]+|[\s:;|$*-]+$/g, '')
  const partes = limpio.match(/^(\d{3,6}(?:[-/ ]\d{1,3})?)[\s:.-]+(?=\p{L})(.+)$/u)
  return partes ? { codigo: partes[1], descripcion: partes[2].trim() } : { descripcion: limpio }
}

export function leerRenglones(lineas: readonly DocumentLine[]): ReciboLeido {
  const recibo: ReciboLeido = { conceptos: [], avisos: [] }
  const rotulados = new Map<string, DatoLeido>()
  let suelto: DatoLeido | undefined
  let seccion: Signo | undefined
  /** Hasta dónde llega el título de la columna de descuentos, cuando las dos van en el mismo renglón. */
  let columnaDescuentos: number | undefined

  lineas.forEach((linea, indice) => {
    const { page, text, caja } = linea
    const plano = simplificar(text)
    if (!plano) return
    const encontrados = pares(text)
    const lugar = { page, lineas: [indice] }

    if (encontrados.length === 0) {
      const [periodo] = periodosDe(text)
      if (periodo) {
        const dato = { valor: periodo, ...lugar }
        if (ROTULO_PERIODO.test(plano)) {
          if (!rotulados.has(periodo)) rotulados.set(periodo, dato)
        } else suelto ??= dato
      }
      const cobros = COBROS.test(plano)
      const descuentos = DESCUENTOS.test(plano)
      if (cobros && descuentos) {
        columnaDescuentos = caja ? caja.izquierda + caja.ancho : undefined
        seccion = undefined
      } else if ((cobros || descuentos) && plano.split(' ').length <= 5) {
        seccion = descuentos ? 'resta' : 'suma'
        columnaDescuentos = undefined
      }
      return
    }

    const derecha = caja && caja.izquierda + caja.ancho
    encontrados.forEach(({ rotulo, importes }, posicion) => {
      const { codigo, descripcion } = separarCodigo(rotulo)
      const nombre = simplificar(descripcion)
      const utiles = importes.filter(({ valor }) => !esCero(valor))
      if (NETO.test(nombre)) {
        const importe = (utiles.at(-1) ?? importes.at(-1)!)
        recibo.neto = { valor: `${importe.menos ? '-' : ''}${importe.valor}`, ...lugar }
        return
      }
      // Los totales y los datos de la persona no son conceptos.
      if (!nombre || TOTAL.test(nombre) || ROTULO_PERSONAL.test(nombre) || /\b\d{2} ?\d{8} ?\d\b/.test(nombre) || utiles.length === 0) return

      const { valor, menos } = utiles.at(-1)!
      // Con las dos columnas impresas, el importe que no es cero dice en cuál está.
      const enSegunda = importes.length === 2 && utiles.length === 1 && importes[1] === utiles[0]
      const enPrimera = importes.length === 2 && utiles.length === 1 && importes[0] === utiles[0]
      const ultimo = posicion === encontrados.length - 1
      const porColumna: Signo | undefined = columnaDescuentos === undefined ? undefined
        : enSegunda ? 'resta' : enPrimera ? 'suma'
          : encontrados.length === 2 ? (posicion === 1 ? 'resta' : 'suma')
            : ultimo && derecha !== undefined ? (derecha >= columnaDescuentos - 0.06 ? 'resta' : 'suma') : undefined
      const signo: Signo = menos ? 'resta' : porColumna ?? seccion ?? (RESTA.test(nombre) ? 'resta' : 'suma')
      recibo.conceptos.push({
        ...(codigo ? { codigo } : {}), descripcion: descripcion.slice(0, 160), monto: valor, signo, ...lugar,
        ...(utiles.length > 1 ? { aviso: `El renglón trae ${utiles.length} importes y se tomó el último.` } : {}),
      })
    })
  })

  recibo.periodo = rotulados.values().next().value ?? suelto
  if (rotulados.size > 1) {
    recibo.avisos.push('El documento nombra más de un mes. Leé un recibo por vez y revisá el período.')
  }
  if (!recibo.conceptos.length) {
    recibo.avisos.push('No encontramos conceptos con importes. ¿Es un recibo de haberes de ANSES? Podés cargarlos a mano acá mismo.')
  }
  return recibo
}
