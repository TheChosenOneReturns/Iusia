import type { DocumentLine } from '../../lib/documentos/tipos'
import type { PayInput, ServiceInput } from './caseDraft'

/**
 * Lee una Historia Laboral ya convertida en renglones de texto (PDF digital u OCR) y propone filas para la carga
 * del caso. No calcula montos: transcribe lo que dice el documento (REM. IMP. SS y S.A.C. por separado; la API
 * descuenta el aguinaldo, contrato T-37) y explica por qué cada fila queda lista, para revisar o afuera.
 *
 * Los servicios salen de la evidencia de aportes del propio documento, no del resumen:
 * - meses con REM. IMP. SS mayor que cero en el detalle posterior a 07/1994, con las fechas exactas de la
 *   relación laboral cuando están;
 * - años de la tabla anterior a 07/1994, con sus días;
 * - meses con pago en Casas Particulares y en Autónomos;
 * - meses que el resumen informa como moratoria de la Ley 27.705 (UCAP o Unidad de Pago) con el pago acreditado en el
 *   plan de pagos: van con `moratoria` y `regimen_moratoria: ley_27705`, así cuentan solo para el requisito.
 * Un mes con REM. IMP. SS en cero y REM. REG. ESP. con importe se declaró en un régimen especial: cuenta como mes con
 * aportes y su importe queda para revisar.
 * Lo que el resumen informa sin evidencia de aportes queda como servicio sin aportes, para revisar.
 */

export type { DocumentLine }

export type Estado = 'lista' | 'revisar'
export type TipoEmpleo = 'dependencia' | 'casas_particulares' | 'autonomo' | 'moratoria'

export interface FilaDocumento<T> {
  id: string
  page: number
  /** Los renglones de los que sale el dato, por su lugar en la lectura: sirven para mostrarlos en el original. */
  lineas: number[]
  /** Empleador o actividad, tal como figura en el documento. */
  origen: string
  cuit?: string
  tipoEmpleo: TipoEmpleo
  row: T
  estado: Estado
  nota?: string
}

export interface Omitida {
  page: number
  lineas: number[]
  seccion: string
  texto: string
  motivo: string
}

export interface Empleo {
  clave: string
  nombre: string
  cuit?: string
  tipo: TipoEmpleo
  /** Período del resumen (AAAA-MM), si figura. */
  desde?: string
  hasta?: string
  mesesConAportes: number
  remuneraciones: number
}

export interface Aviso {
  nivel: 'info' | 'advertencia'
  texto: string
}

export interface HistoryDocument {
  formato: 'anses' | 'generico' | 'desconocido'
  /** Fecha de emisión del documento (AAAA-MM-DD). */
  emitido?: string
  /** «Apellido y nombre» del encabezado, en mayúsculas y minúsculas: para nombrar el caso si la persona lo elige. */
  nombre?: string
  /** Fin del último servicio listo con aportes (AAAA-MM-DD): la fecha de cese probable. */
  ceseSugerido?: string
  ocr: boolean
  empleos: Empleo[]
  services: FilaDocumento<ServiceInput>[]
  payments: FilaDocumento<PayInput>[]
  omitidas: Omitida[]
  avisos: Aviso[]
}

type Seccion =
  | 'inicio' | 'resumen' | 'relacion' | 'anteriores' | 'posteriores'
  | 'autonomos' | 'casas' | 'monotributo' | 'pagos' | 'plan' | 'otra'

type Contexto = 'autonomos' | 'casas' | 'monotributo'

const nombresSeccion: Record<Seccion, string> = {
  inicio: 'Encabezado',
  resumen: 'Resumen',
  relacion: 'Relación laboral',
  anteriores: 'Aportes anteriores a 07/1994',
  posteriores: 'Aportes desde 07/1994',
  autonomos: 'Autónomos',
  casas: 'Casas particulares',
  monotributo: 'Monotributo',
  pagos: 'Detalle de pagos',
  plan: 'Plan de pagos',
  otra: 'Otros registros',
}

// --- Texto ---------------------------------------------------------------------------------------

const CUIT = String.raw`\d{2}-\d{8}-\d`
const PERIODO = String.raw`\d{1,2}\/\d{4}`
const FECHA = String.raw`\d{2}\/\d{2}\/\d{4}`
const IMPORTE = String.raw`\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}`

const particulas = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'da', 'di', 'van', 'von'])

/** «PEREZ DE LA FUENTE MARIA» → «Perez de la Fuente Maria»: el documento lo trae todo en mayúsculas. */
export function nombrePropio(texto: string) {
  return texto.toLocaleLowerCase('es-AR').split(' ').filter(Boolean)
    .map((palabra, i) => i > 0 && particulas.has(palabra) ? palabra : palabra.replace(/(^|[-'])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toLocaleUpperCase('es-AR')))
    .join(' ')
}

/** El nombre después de «APELLIDO Y NOMBRE:», hasta el próximo rótulo del encabezado o el CUIL. */
const filaNombre = /apellido y nombre\s*:?\s*(.+?)(?=\s+(?:cuit|cuil|acreditado|vigente|dni|documento)\b|\s+\d{2}-\d{8}-\d|$)/i

function limpiar(texto: string) {
  return texto
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/(\d{2})\s*-\s*(\d{8})\s*-\s*(\d)\b/g, '$1-$2-$3')
    .replace(/(\d{1,2})\s*\/\s*(\d{4})\b/g, '$1/$2')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Para reconocer títulos: sin acentos, sin puntos ni dos puntos y en minúsculas. */
function palabras(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').replace(/[.:]/g, ' ')
    .toLowerCase().replace(/\s+/g, ' ').trim()
}

function periodo(valor: string): string | undefined {
  const [mes, anio] = valor.split('/').map(Number)
  if (!(mes >= 1 && mes <= 12 && anio >= 1900 && anio <= 2100)) return undefined
  return `${anio}-${String(mes).padStart(2, '0')}`
}

function fecha(valor: string): string | undefined {
  const [dia, mes, anio] = valor.split('/').map(Number)
  const iso = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return date.getUTCDate() === dia && date.getUTCMonth() + 1 === mes ? iso : undefined
}

/** Importe del documento («1.234,56», «1234,56» o «1234.56») como texto del contrato («1234.56»). */
function importe(valor: string): string | undefined {
  if (!new RegExp(`^(?:${IMPORTE})$`).test(valor)) return undefined
  return valor.includes(',') ? valor.replaceAll('.', '').replace(',', '.') : valor
}

const esCero = (monto: string) => /^0+\.00$/.test(monto)
/** Compara importes del contrato sin pasar por float: solo para detectar, nunca para calcular. */
const centavos = (monto: string) => BigInt(monto.replace('.', ''))

function ultimoDia(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  return `${mes}-${String(new Date(Date.UTC(anio, numero, 0)).getUTCDate()).padStart(2, '0')}`
}

function siguiente(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  return numero === 12 ? `${anio + 1}-01` : `${anio}-${String(numero + 1).padStart(2, '0')}`
}

function mesAnterior(mes: string) {
  const [anio, numero] = mes.split('-').map(Number)
  return numero === 1 ? `${anio - 1}-12` : `${anio}-${String(numero - 1).padStart(2, '0')}`
}

function mesesEntre(desde: string, hasta: string) {
  const meses: string[] = []
  for (let mes = desde; mes <= hasta && meses.length < 1200; mes = siguiente(mes)) meses.push(mes)
  return meses
}

/** Agrupa meses en tramos consecutivos. */
function tramos(meses: Iterable<string>) {
  const grupos: [string, string][] = []
  for (const mes of [...new Set(meses)].sort()) {
    const ultimo = grupos.at(-1)
    if (ultimo && siguiente(ultimo[1]) === mes) ultimo[1] = mes
    else grupos.push([mes, mes])
  }
  return grupos
}

const formatoMes = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

// --- Títulos de la Historia Laboral de ANSES -----------------------------------------------------

const titulos: [RegExp, Seccion | 'ignorar'][] = [
  [/^resumen (?:de (?:la )?)?historia laboral\b/, 'resumen'],
  [/^relacion laboral$/, 'relacion'],
  [/^aportes en relacion de dependencia anteriores\b/, 'anteriores'],
  [/^aportes en relacion de dependencia posteriores\b/, 'posteriores'],
  [/^(?:historico de )?autonomos$/, 'autonomos'],
  [/^padron unico contribuyente\b/, 'autonomos'],
  [/^monotributo(?: social\s*\/\s*efector social)?$/, 'monotributo'],
  [/^casas particulares$/, 'casas'],
  [/^detalle de pagos\b/, 'pagos'],
  [/^plan de pagos$/, 'plan'],
  [/^(?:desempleo|blanqueo|provinciales|seguro de capacitacion y empleo|talleres protegidos|acomp social\s*\/\s*p trabajo|reconocimiento de servicios|reconocimientos provinciales)$/, 'otra'],
  [/^(?:toda la historia laboral|hasta \d{2}\/\d{2}|desde \d{2}\/\d{2}|no registra)$/, 'ignorar'],
]

/** Encabezados de columnas: no cambian de sección. */
const columnas = /^(?:razon social\b|total\b|movimiento\b|categoria\b|desde hasta\b|p periodo concepto\b|deposito\b|cuit apellido\b|empleador\b|trabajo documento\b|ingreso numero\b)/

const filaResumen = new RegExp(`^(.+?) (${CUIT}|\\d{6,11}) (${PERIODO})(?: (${PERIODO}|-))?$`)
/** La moratoria figura en el resumen sin CUIT ni cuenta: «UCAP UNIDAD CANCELACION APORTE 08/1990 09/1996». */
const filaResumenSinCuenta = new RegExp(`^(.+?) (${PERIODO})(?: (${PERIODO}|-))?$`)
/** Plan de pagos: período regularizado, importe, VEP, mes de pago, importe total y estado. */
const filaPlan = new RegExp(`^(${PERIODO}) (${IMPORTE}) (\\d{6,}) (${PERIODO}) (${IMPORTE}) (.+)$`)
const filaRelacion = new RegExp(`(${CUIT}) (${FECHA}) ([A-Z]{1,3}) (${FECHA})(?: (${FECHA}))?`)
const filaAnterior = /(?:^|\s)(\d{6,11}) (\d{4}) (\d{2}) (\d{2})\/(\d{2}) ?- ?(\d{2})\/(\d{2}) (\d{1,2})$/
const filaMensual = new RegExp(`^(.+?) (${CUIT}) ((?:[A-Z]{1,2} ){0,2})(${PERIODO}) (\\d{1,2}) (\\d{1,4}) (\\S+) (\\S+) (\\S+) (\\S+)$`)
const filaPago = new RegExp(`^([A-Z]) (${PERIODO}) ([A-Z0-9]{2,4}) (${IMPORTE}) ${FECHA} ${FECHA}$`)
const filaCasas = new RegExp(`^(${CUIT}) (.+?) (${FECHA})(?: (${FECHA}))? ([A-Z]{1,3}) (${FECHA})$`)
const pareceDato = new RegExp(`${PERIODO}|${CUIT}`)

interface Mensual {
  page: number
  linea: number
  nombre: string
  cuit: string
  codigos: string[]
  periodo: string
  imponible: string
  especial: string
  sac: string
}

interface Resumen { page: number; linea: number; nombre: string; id: string; desde: string; hasta?: string; tipo: TipoEmpleo }
interface Anterior { page: number; linea: number; cuenta: string; desde: string; hasta: string; meses: number }
interface Pago { page: number; linea: number; contexto: Contexto; periodo: string }
interface Moratoria { page: number; linea: number; nombre: string; desde: string; hasta?: string; etiqueta: string }
interface CuotaPlan { linea: number; periodo: string; acreditada: boolean }

/**
 * Moratorias de la Ley 27.705 por el nombre del resumen (cortado a 30 caracteres). Las dos van al servicio como
 * `ley_27705`: cuentan solo para el mínimo de servicios de la PBU (arts. 7 y 17, contrato T-39).
 */
function moratoriaDelResumen(nombre: string): string | undefined {
  // Al comienzo del nombre: una razón social que solo contiene esas palabras sigue siendo un empleo.
  const texto = palabras(nombre)
  if (/^(?:ucap\b|unidad (?:de )?cancelacion\b)/.test(texto)) return 'UCAP (Ley 27.705, cap. III)'
  if (/^unidad de pago\b/.test(texto)) return 'Unidad de Pago (Ley 27.705, cap. II)'
  return undefined
}

function tipoDelResumen(nombre: string): TipoEmpleo {
  const texto = palabras(nombre)
  if (/\bautonom/.test(texto)) return 'autonomo'
  // El resumen corta la razón social a 30 caracteres: «PAGOS Y TRANSF CASAS PARTICULA».
  if (/\bcasas? partic/.test(texto)) return 'casas_particulares'
  return 'dependencia'
}

export const notaAguinaldoSinSeparar = 'Junio o diciembre con REM. IMP. SS cerca de 1,5 veces los meses vecinos y S.A.C. en cero: puede incluir el aguinaldo sin separar. Revisá el recibo o la certificación de servicios; si lo incluye, cargá ese importe como aguinaldo.'

// --- ANSES -----------------------------------------------------------------------------------------

type Linea = { page: number; linea: number; text: string; clave: string }

function leerAnses(lineas: Linea[], doc: HistoryDocument) {
  const resumen: Resumen[] = []
  const altas = new Map<string, { alta?: string; baja?: string }>()
  const anteriores: Anterior[] = []
  const mensuales: Mensual[] = []
  const pagos: Pago[] = []
  const moratorias: Moratoria[] = []
  const cuotas: CuotaPlan[] = []
  let seccion: Seccion = 'inicio'
  let contexto: Contexto = 'autonomos'
  let columnasMensuales = false
  // Secciones informativas (plan de pagos, desempleo…): se resumen en un renglón por sección, no uno por fila.
  let tituloInformativo = ''
  const informativos = new Map<string, { page: number; lineas: number[]; periodos: string[] }>()
  let actual = 0

  const omitir = (page: number, texto: string, motivo: string) =>
    doc.omitidas.push({ page, lineas: [actual], seccion: nombresSeccion[seccion === 'pagos' ? contexto : seccion], texto, motivo })

  for (const { page, linea, text, clave } of lineas) {
    actual = linea
    if (/^\d+ ?\/ ?\d+$/.test(text)) continue // número de página
    if (clave.startsWith('apellido y nombre')) {
      const nombre = text.match(filaNombre)?.[1]?.replace(/[:/]+$/, '').trim()
      if (nombre && /\p{L}{2}/u.test(nombre) && !/\d/.test(nombre)) doc.nombre ??= nombrePropio(nombre)
      // No inferir el sexo a partir del CUIL. Resolución MTEySS 286/2021, art. 1.
      // https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-286-2021-350568/texto
      continue
    }
    if (seccion === 'inicio' && !doc.emitido) {
      const emision = text.match(new RegExp(`^\\d{11} (${FECHA}) \\d{2}:\\d{2}`))?.[1]
      if (emision) doc.emitido = fecha(emision)
    }

    const titulo = titulos.find(([patron]) => patron.test(clave))?.[1]
    if (titulo === 'ignorar') continue
    if (titulo) {
      if (titulo === 'otra' || titulo === 'plan') tituloInformativo = text.charAt(0).toLocaleUpperCase('es-AR') + text.slice(1).toLocaleLowerCase('es-AR')
      if (titulo === 'autonomos' || titulo === 'casas' || titulo === 'monotributo') contexto = titulo
      seccion = titulo
      columnasMensuales = false
      continue
    }
    if (columnas.test(clave)) {
      if (seccion === 'posteriores' && /\b(?:imp ss|s a c)\b/.test(clave)) columnasMensuales = true
      continue
    }

    switch (seccion) {
      case 'resumen': {
        const partes = text.match(filaResumen)
        const fila = partes ? { nombre: partes[1], desde: partes[3], hasta: partes[4] } : (() => {
          const sinCuenta = text.match(filaResumenSinCuenta)
          return sinCuenta ? { nombre: sinCuenta[1], desde: sinCuenta[2], hasta: sinCuenta[3] } : undefined
        })()
        const desde = fila && periodo(fila.desde)
        const hasta = fila?.hasta && fila.hasta !== '-' ? periodo(fila.hasta) : undefined
        const etiqueta = fila && moratoriaDelResumen(fila.nombre)
        if (fila && desde && etiqueta) {
          moratorias.push({ page, linea, nombre: fila.nombre, desde, hasta, etiqueta })
        } else if (partes && desde) {
          resumen.push({ page, linea, nombre: partes[1], id: partes[2], desde, hasta, tipo: tipoDelResumen(partes[1]) })
        } else if (pareceDato.test(text)) {
          omitir(page, text, 'No se pudieron separar las columnas del resumen.')
        }
        break
      }
      case 'relacion': {
        const partes = text.match(filaRelacion)
        if (!partes) break // el nombre de la razón social ocupa varios renglones
        const registro = altas.get(partes[1]) ?? {}
        const alta = fecha(partes[4])
        const baja = partes[5] ? fecha(partes[5]) : undefined
        if (alta && (!registro.alta || alta < registro.alta)) registro.alta = alta
        if (baja && (!registro.baja || baja > registro.baja)) registro.baja = baja
        altas.set(partes[1], registro)
        break
      }
      case 'anteriores': {
        const partes = text.match(filaAnterior)
        if (!partes) {
          if (/\d{4} \d{2} \d{2}\//.test(text)) omitir(page, text, 'No se pudieron separar las columnas del año.')
          break
        }
        const [, cuenta, anio, , d1, m1, d2, m2, meses] = partes
        const desde = fecha(`${d1}/${m1}/${anio}`)
        const hasta = fecha(`${d2}/${m2}/${anio}`)
        if (desde && hasta && desde <= hasta) anteriores.push({ page, linea, cuenta, desde, hasta, meses: Number(meses) })
        else omitir(page, text, 'Fechas del año ilegibles o fuera de orden.')
        break
      }
      case 'posteriores': {
        const partes = text.match(filaMensual)
        if (!partes) {
          if (pareceDato.test(text)) omitir(page, text, 'No se pudieron separar todas las columnas del mes.')
          break
        }
        const [, nombre, cuit, codigos, mesTexto, dias, , , imp, esp, sacTexto] = partes
        const mes = periodo(mesTexto)
        const [imponible, especial, sac] = [imp, esp, sacTexto].map(importe)
        if (!columnasMensuales) {
          omitir(page, text, 'Falta el encabezado de columnas que identifica REM. IMP. SS.')
        } else if (!mes || !imponible || !especial || !sac || Number(dias) > 31) {
          omitir(page, text, 'Período o importes ilegibles.')
        } else {
          mensuales.push({ page, linea, nombre, cuit, codigos: codigos.trim().split(' ').filter(Boolean), periodo: mes, imponible, especial, sac })
        }
        break
      }
      case 'pagos': {
        const partes = text.match(filaPago)
        const mes = partes && periodo(partes[2])
        if (partes && mes) pagos.push({ page, linea, contexto, periodo: mes })
        else if (pareceDato.test(text)) omitir(page, text, 'No se pudieron separar las columnas del pago.')
        break
      }
      case 'casas': {
        const partes = text.match(filaCasas)
        if (partes) {
          altas.set('casas:' + partes[1], { alta: fecha(partes[3]), baja: partes[4] ? fecha(partes[4]) : undefined })
        }
        break
      }
      case 'plan':
      case 'otra': {
        if (!/\d/.test(text)) break
        if (seccion === 'plan') {
          const partes = text.match(filaPlan)
          const mes = partes && periodo(partes[1])
          if (partes && mes) cuotas.push({ linea, periodo: mes, acreditada: /\bacreditad/.test(palabras(partes[6])) })
        }
        const seccionInformativa = informativos.get(tituloInformativo) ?? { page, lineas: [], periodos: [] }
        seccionInformativa.lineas.push(linea)
        for (const [, mes, anio] of text.matchAll(/\b(\d{1,2})\/(\d{4})\b/g)) seccionInformativa.periodos.push(`${anio}-${mes.padStart(2, '0')}`)
        informativos.set(tituloInformativo, seccionInformativa)
        break
      }
      default:
        // Encabezado, altas y categorías del padrón: los aportes salen del detalle de pagos.
        break
    }
  }

  const planUsado = armarAnses(doc, { resumen, altas, anteriores, mensuales, pagos, moratorias, cuotas })
  for (const [titulo, { page, lineas: renglones, periodos }] of informativos) {
    const filas = renglones.length
    // El plan de una moratoria del resumen ya se incorporó con sus meses.
    if (planUsado && /^plan de pagos/i.test(titulo)) continue
    periodos.sort()
    const rango = periodos.length ? ` de ${formatoMes(periodos[0])} a ${formatoMes(periodos.at(-1)!)}` : ''
    doc.omitidas.push({ page, lineas: renglones, seccion: titulo || nombresSeccion.otra, texto: `${plural(filas, 'renglón', 'renglones')}${rango}`, motivo: 'Registro informativo: no se incorpora solo. Revisalo con el original.' })
    if (/^plan de pagos/i.test(titulo)) {
      // Los renglones mezclan los meses regularizados y las cuotas: se dice el rango de períodos, sin llamarlos cuotas.
      doc.avisos.push({ nivel: 'info', texto: `Registra un plan de pagos de ${plural(filas, 'renglón', 'renglones')}${rango ? `, con períodos${rango}` : ''}: es una moratoria o una deuda regularizada, no remuneraciones. Si es una moratoria, revisala en Moratoria.` })
    }
  }
}

const etiquetas: Record<Contexto, { origen: string; tipo: TipoEmpleo; clave: string }> = {
  casas: { origen: 'Casas particulares', tipo: 'casas_particulares', clave: 'casas_particulares' },
  autonomos: { origen: 'Autónomos', tipo: 'autonomo', clave: 'autonomo' },
  monotributo: { origen: 'Monotributo', tipo: 'autonomo', clave: 'autonomo' },
}

function armarAnses(doc: HistoryDocument, datos: {
  resumen: Resumen[]
  altas: Map<string, { alta?: string; baja?: string }>
  anteriores: Anterior[]
  mensuales: Mensual[]
  pagos: Pago[]
  moratorias: Moratoria[]
  cuotas: CuotaPlan[]
}): boolean {
  const { resumen, altas, anteriores, mensuales, pagos, moratorias, cuotas } = datos
  let numero = 0
  const id = (prefijo: string) => `${prefijo}-${++numero}`
  const nombrePorId = new Map(resumen.map((r) => [r.id, r.nombre]))
  const nombre = (cuit: string, otro: string) => nombrePorId.get(cuit) ?? otro
  const tope = doc.emitido?.slice(0, 7)

  // Remuneraciones: REM. IMP. SS y S.A.C. tal como figuran.
  const vistos = new Set<string>()
  const porCuit = new Map<string, Mensual[]>()
  let duplicadas = 0
  let sacSeparado = 0
  let soloEspecial = 0
  for (const mensual of mensuales) {
    const claveFila = [mensual.cuit, mensual.periodo, mensual.imponible, mensual.especial, mensual.sac].join('|')
    if (vistos.has(claveFila)) {
      duplicadas += 1
      continue
    }
    vistos.add(claveFila)
    porCuit.set(mensual.cuit, [...(porCuit.get(mensual.cuit) ?? []), mensual])
  }

  for (const [cuit, filas] of porCuit) {
    const origen = nombre(cuit, filas[0].nombre)
    for (const mensual of filas) {
      if (esCero(mensual.imponible) && esCero(mensual.especial)) {
        doc.omitidas.push({ page: mensual.page, lineas: [mensual.linea], seccion: nombresSeccion.posteriores, texto: `${origen} · ${formatoMes(mensual.periodo)}`, motivo: 'REM. IMP. SS en cero: el mes no tiene remuneración sujeta a aportes.' })
        continue
      }
      if (esCero(mensual.imponible)) {
        // El empleador declaró el mes en un régimen especial: el aporte existe, pero el importe no es REM. IMP. SS.
        soloEspecial += 1
        doc.payments.push({
          id: id('r'), page: mensual.page, lineas: [mensual.linea], origen, cuit, tipoEmpleo: 'dependencia', estado: 'revisar',
          row: {
            periodo: mensual.periodo, monto: mensual.especial, tipo: 'dependencia',
            ...(!esCero(mensual.sac) && centavos(mensual.sac) <= centavos(mensual.especial) ? { sac: mensual.sac } : {}),
          },
          nota: 'REM. IMP. SS en cero y REM. REG. ESP. con importe: el mes se declaró en un régimen especial. Se propone ese importe; confirmá en el recibo o la certificación de servicios cuál es la remuneración sujeta a aportes.',
        })
        continue
      }
      const fila: FilaDocumento<PayInput> = {
        id: id('r'), page: mensual.page, lineas: [mensual.linea], origen, cuit, tipoEmpleo: 'dependencia', estado: 'lista',
        row: { periodo: mensual.periodo, monto: mensual.imponible, tipo: 'dependencia' },
      }
      const otros = mensual.codigos.filter((codigo) => codigo !== 'C')
      if (!esCero(mensual.sac)) {
        if (centavos(mensual.sac) <= centavos(mensual.imponible)) {
          fila.row.sac = mensual.sac
          fila.nota = 'Incluye aguinaldo (columna S.A.C.): se carga aparte y la API lo descuenta del promedio.'
          sacSeparado += 1
        } else {
          fila.estado = 'revisar'
          fila.nota = 'La columna S.A.C. supera a REM. IMP. SS. Revisá el original.'
        }
      }
      if (!esCero(mensual.especial)) {
        fila.estado = 'revisar'
        fila.nota = 'Informa remuneración de un régimen especial (REM. REG. ESP.). Revisá qué importe corresponde.'
      } else if (otros.length) {
        fila.estado = 'revisar'
        fila.nota = `Código «${otros.join(' ')}» en las columnas P y T.R. (no es «C»). Verificá en el original si se computa.`
      } else if (tope && mensual.periodo > tope) {
        fila.estado = 'revisar'
        fila.nota = 'El período es posterior a la emisión del documento.'
      } else if (esCero(mensual.sac) && /-(?:06|12)$/.test(mensual.periodo) && pareceConAguinaldo(mensual, filas)) {
        fila.estado = 'revisar'
        fila.nota = notaAguinaldoSinSeparar
      }
      doc.payments.push(fila)
    }
  }

  // Servicios con evidencia de aportes.
  const cubiertos = new Map<string, Set<string>>() // clave → meses con aportes
  const cubrir = (clave: string, meses: Iterable<string>) => {
    const conjunto = cubiertos.get(clave) ?? new Set<string>()
    for (const mes of meses) conjunto.add(mes)
    cubiertos.set(clave, conjunto)
  }

  for (const [cuit, filas] of porCuit) {
    const conAportes = filas.filter((fila) => !esCero(fila.imponible) || !esCero(fila.especial)).map((fila) => fila.periodo)
    const especiales = new Set(filas.filter((fila) => esCero(fila.imponible) && !esCero(fila.especial)).map((fila) => fila.periodo))
    const origen = nombre(cuit, filas[0].nombre)
    const relacion = altas.get(cuit)
    const grupos = tramos(conAportes)
    grupos.forEach(([desde, hasta], indice) => {
      const ultimo = indice === grupos.length - 1
      const inicio = indice === 0 && relacion?.alta?.startsWith(desde) ? relacion.alta : `${desde}-01`
      const fin = ultimo && relacion?.baja?.startsWith(hasta) ? relacion.baja : ultimoDia(hasta)
      const vigente = ultimo && !relacion?.baja && tope !== undefined && hasta >= mesAnterior(tope)
      const enEspecial = mesesEntre(desde, hasta).filter((mes) => especiales.has(mes)).length
      const propias = filas.filter((fila) => fila.periodo >= desde && fila.periodo <= hasta)
      doc.services.push({
        id: id('s'), page: propias[0].page, lineas: propias.map((fila) => fila.linea), origen, cuit, tipoEmpleo: 'dependencia', estado: 'lista',
        row: { desde: inicio, hasta: fin, tipo: 'dependencia', con_aportes: true },
        nota: [
          `${plural(mesesEntre(desde, hasta).length, 'mes', 'meses')} con aportes en el detalle mensual.`,
          enEspecial ? `${plural(enEspecial, 'de ellos se declaró', 'de ellos se declararon')} en un régimen especial (REM. REG. ESP.).` : '',
          inicio !== `${desde}-01` ? 'Inicio según la relación laboral.' : '',
          vigente ? 'Sigue vigente al emitirse el documento: si el cese es posterior, extendé el fin.' : '',
        ].filter(Boolean).join(' '),
      })
    })
    cubrir(cuit, conAportes)
  }

  for (const anterior of anteriores) {
    doc.services.push({
      id: id('s'), page: anterior.page, lineas: [anterior.linea], origen: nombre(anterior.cuenta, `Cuenta ${anterior.cuenta}`), cuit: anterior.cuenta,
      tipoEmpleo: 'dependencia', estado: 'lista',
      row: { desde: anterior.desde, hasta: anterior.hasta, tipo: 'dependencia', con_aportes: true },
      nota: `Año ${anterior.desde.slice(0, 4)} en la tabla anterior a 07/1994: ${plural(anterior.meses, 'mes trabajado', 'meses trabajados')}.`,
    })
    cubrir(anterior.cuenta, mesesEntre(anterior.desde.slice(0, 7), anterior.hasta.slice(0, 7)))
  }

  for (const contexto of ['casas', 'autonomos', 'monotributo'] as const) {
    const propios = pagos.filter((pago) => pago.contexto === contexto)
    if (!propios.length) continue
    const { origen, tipo, clave } = etiquetas[contexto]
    for (const [desde, hasta] of tramos(propios.map((pago) => pago.periodo))) {
      const cantidad = mesesEntre(desde, hasta).length
      const delTramo = propios.filter((pago) => pago.periodo >= desde && pago.periodo <= hasta)
      doc.services.push({
        id: id('s'), page: delTramo[0].page, lineas: delTramo.map((pago) => pago.linea), origen, tipoEmpleo: tipo,
        estado: tipo === 'autonomo' ? 'revisar' : 'lista',
        row: { desde: `${desde}-01`, hasta: ultimoDia(hasta), tipo: tipo === 'autonomo' ? 'autonomo' : 'dependencia', con_aportes: true },
        nota: tipo === 'autonomo'
          ? `${plural(cantidad, 'mes', 'meses')} con pago. Para el haber hace falta la renta de referencia de la categoría (Res. SSS 3/2021, ap. 6), que el documento no informa: cargala en Remuneraciones.`
          : `${plural(cantidad, 'mes', 'meses')} con pago: cada uno cuenta como mes con aportes. La Historia Laboral no informa la remuneración de casas particulares.`,
      })
    }
    cubrir(clave, propios.map((pago) => pago.periodo))
  }

  // Moratorias de la Ley 27.705 que informa el resumen: cuenta cada mes con el pago acreditado en el plan de pagos.
  const acreditados = new Set(cuotas.filter((cuota) => cuota.acreditada).map((cuota) => cuota.periodo))
  let mesesMoratoria = 0
  let mesesSinPago = 0
  for (const entrada of moratorias) {
    const meses = mesesEntre(entrada.desde, entrada.hasta ?? tope ?? entrada.desde)
    const pagados = meses.filter((mes) => acreditados.has(mes))
    const row = (desde: string, hasta: string): ServiceInput => ({
      desde: `${desde}-01`, hasta: ultimoDia(hasta), tipo: 'autonomo', con_aportes: true, moratoria: true, regimen_moratoria: 'ley_27705',
    })
    for (const [desde, hasta] of tramos(pagados)) {
      doc.services.push({
        id: id('s'), page: entrada.page, lineas: [entrada.linea, ...cuotas.filter((cuota) => cuota.acreditada && cuota.periodo >= desde && cuota.periodo <= hasta).map((cuota) => cuota.linea)],
        origen: entrada.nombre, tipoEmpleo: 'moratoria', estado: 'lista', row: row(desde, hasta),
        nota: `${plural(mesesEntre(desde, hasta).length, 'mes regularizado', 'meses regularizados')} con la ${entrada.etiqueta}, con el pago acreditado en el plan de pagos. Cuentan para el requisito de servicios, no para la PC ni la PAP (Ley 27.705, arts. 7 y 17).`,
      })
    }
    for (const [desde, hasta] of tramos(meses.filter((mes) => !acreditados.has(mes)))) {
      doc.services.push({
        id: id('s'), page: entrada.page, lineas: [entrada.linea], origen: entrada.nombre, tipoEmpleo: 'moratoria', estado: 'revisar', row: row(desde, hasta),
        nota: `El resumen lo informa como ${entrada.etiqueta}, pero el plan de pagos no muestra el pago acreditado de esos meses. Elegilo solo si está pago.`,
      })
    }
    mesesMoratoria += pagados.length
    mesesSinPago += meses.length - pagados.length
    cubrir('moratoria', pagados)
  }

  // Lo que el resumen informa sin evidencia de aportes en el documento.
  const claveDe = (entrada: Resumen) => entrada.tipo === 'dependencia' ? entrada.id : entrada.tipo
  for (const entrada of resumen) {
    const fin = entrada.hasta ?? tope ?? entrada.desde
    const sinEvidencia = mesesEntre(entrada.desde, fin).filter((mes) => !cubiertos.get(claveDe(entrada))?.has(mes))
    for (const [desde, hasta] of tramos(sinEvidencia)) {
      doc.services.push({
        id: id('s'), page: entrada.page, lineas: [entrada.linea], origen: entrada.nombre, cuit: entrada.id.includes('-') ? entrada.id : undefined,
        tipoEmpleo: entrada.tipo, estado: 'revisar',
        row: { desde: `${desde}-01`, hasta: ultimoDia(hasta), tipo: entrada.tipo === 'autonomo' ? 'autonomo' : 'dependencia', con_aportes: false },
        nota: `El resumen lo informa de ${formatoMes(desde)} a ${formatoMes(hasta)}, pero el documento no detalla aportes para esos meses.`,
      })
    }
  }
  doc.services.sort((a, b) => a.row.desde.localeCompare(b.row.desde) || a.row.hasta.localeCompare(b.row.hasta))

  // Empleos, para el resumen de la pantalla.
  const empleos = new Map<string, Empleo>()
  for (const entrada of resumen) {
    const clave = claveDe(entrada)
    const empleo = empleos.get(clave) ?? {
      clave,
      nombre: entrada.tipo === 'dependencia' ? entrada.nombre : etiquetas[entrada.tipo === 'autonomo' ? 'autonomos' : 'casas'].origen,
      cuit: entrada.tipo === 'dependencia' ? entrada.id : undefined,
      tipo: entrada.tipo, mesesConAportes: 0, remuneraciones: 0,
    }
    if (!empleo.desde || entrada.desde < empleo.desde) empleo.desde = entrada.desde
    const fin = entrada.hasta ?? tope
    if (fin && (!empleo.hasta || fin > empleo.hasta)) empleo.hasta = fin
    empleos.set(clave, empleo)
  }
  for (const entrada of moratorias) {
    const empleo = empleos.get('moratoria') ?? { clave: 'moratoria', nombre: entrada.nombre, tipo: 'moratoria', mesesConAportes: 0, remuneraciones: 0 }
    if (!empleo.desde || entrada.desde < empleo.desde) empleo.desde = entrada.desde
    const fin = entrada.hasta ?? tope
    if (fin && (!empleo.hasta || fin > empleo.hasta)) empleo.hasta = fin
    empleos.set('moratoria', empleo)
  }
  for (const [clave, meses] of cubiertos) {
    const empleo = empleos.get(clave)
    if (empleo) empleo.mesesConAportes = meses.size
    else empleos.set(clave, { clave, nombre: nombre(clave, porCuit.get(clave)?.[0].nombre ?? `Cuenta ${clave}`), cuit: clave, tipo: 'dependencia', mesesConAportes: meses.size, remuneraciones: 0 })
  }
  for (const pago of doc.payments) {
    const empleo = pago.cuit ? empleos.get(pago.cuit) : undefined
    if (empleo) empleo.remuneraciones += 1
  }
  doc.empleos = [...empleos.values()].sort((a, b) => (a.desde ?? '9999').localeCompare(b.desde ?? '9999'))

  // Avisos.
  const porMes = new Map<string, Set<string>>()
  for (const pago of doc.payments) porMes.set(pago.row.periodo, new Set([...(porMes.get(pago.row.periodo) ?? []), pago.cuit ?? '']))
  const simultaneos = [...porMes.values()].filter((cuits) => cuits.size > 1).length
  const sinSeparar = doc.payments.filter((pago) => pago.nota === notaAguinaldoSinSeparar).length
  if (sacSeparado) doc.avisos.push({ nivel: 'info', texto: `${plural(sacSeparado, 'mes trae', 'meses traen')} el aguinaldo en la columna S.A.C.: se carga aparte y la API lo descuenta del promedio.` })
  if (sinSeparar) doc.avisos.push({ nivel: 'advertencia', texto: `${plural(sinSeparar, 'mes de junio o diciembre parece', 'meses de junio o diciembre parecen')} incluir el aguinaldo sin separar. Quedan para revisar.` })
  if (simultaneos) doc.avisos.push({ nivel: 'info', texto: `En ${plural(simultaneos, 'mes hay', 'meses hay')} más de un empleador: se cargan por separado y la API los suma antes del tope.` })
  if (duplicadas) doc.avisos.push({ nivel: 'info', texto: `Se descartaron ${plural(duplicadas, 'fila repetida', 'filas repetidas')} (mismo empleador, mes e importes).` })
  if (mesesMoratoria) doc.avisos.push({ nivel: 'info', texto: `${plural(mesesMoratoria, 'mes figura', 'meses figuran')} como moratoria de la Ley 27.705 con el pago acreditado en el plan de pagos: se cargan con el régimen y cuentan solo para el requisito de servicios.` })
  if (mesesSinPago) doc.avisos.push({ nivel: 'advertencia', texto: `${plural(mesesSinPago, 'mes de moratoria no muestra', 'meses de moratoria no muestran')} el pago acreditado en el plan de pagos: quedan para revisar.` })
  if (soloEspecial) doc.avisos.push({ nivel: 'advertencia', texto: `${plural(soloEspecial, 'mes trae', 'meses traen')} la remuneración solo en REM. REG. ESP. (régimen especial): cuentan como meses con aportes y el importe queda para revisar.` })
  if (doc.services.some((servicio) => servicio.tipoEmpleo === 'autonomo' && servicio.row.con_aportes)) {
    doc.avisos.push({ nivel: 'advertencia', texto: 'Los aportes como autónomo quedan para revisar: el documento no informa la categoría para la renta de referencia.' })
  }
  if (!doc.payments.length && !doc.services.length) {
    doc.avisos.push({ nivel: 'advertencia', texto: 'Se reconoció el formato de ANSES, pero ninguna fila con datos. Si es una foto, probá con la página completa y los encabezados visibles.' })
  }
  // El plan se incorporó solo si algún pago cayó en un mes de moratoria; si no, sigue como registro informativo.
  return mesesMoratoria > 0
}

/** Junio o diciembre ~1,5 veces la mediana de los meses vecinos del mismo empleador (sin junio ni diciembre). */
function pareceConAguinaldo(mensual: Mensual, filas: Mensual[]) {
  const indiceDe = (mes: string) => {
    const [anio, numero] = mes.split('-').map(Number)
    return anio * 12 + numero
  }
  const propio = indiceDe(mensual.periodo)
  const vecinos = filas
    .filter((fila) => !esCero(fila.imponible) && !/-(?:06|12)$/.test(fila.periodo) && Math.abs(indiceDe(fila.periodo) - propio) <= 3)
    .map((fila) => centavos(fila.imponible))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (vecinos.length < 2) return false
  const mediana = vecinos[Math.floor(vecinos.length / 2)]
  const monto = centavos(mensual.imponible)
  // Entre 1,4 y 1,6 veces la mediana, en enteros.
  return monto * 10n >= mediana * 14n && monto * 10n <= mediana * 16n
}

// --- Otros formatos ----------------------------------------------------------------------------

const mesesNombre: Record<string, string> = {
  ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06', jul: '07', ago: '08', sep: '09', set: '09', oct: '10', nov: '11', dic: '12',
}

function periodoGenerico(texto: string): string | undefined {
  const numerico = texto.match(/\b(\d{1,2})[/-](\d{4})\b/)
  if (numerico) return periodo(`${numerico[1]}/${numerico[2]}`)
  const iso = texto.match(/\b(\d{4})-(\d{2})\b(?!-\d)/)
  if (iso) return periodo(`${iso[2]}/${iso[1]}`)
  const nombre = palabras(texto).match(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*[ ./-]+(\d{4})\b/)
  return nombre ? `${nombre[2]}-${mesesNombre[nombre[1]]}` : undefined
}

/**
 * Cualquier otra planilla de remuneraciones (certificación de servicios, Mis Aportes, recibos tabulados): una fila
 * con un período y un importe se propone para revisar; dos fechas en orden, como un servicio. Nada queda listo
 * solo: el formato no dice qué columna es la remuneración sujeta a aportes.
 */
function leerGenerico(lineas: Linea[], doc: HistoryDocument) {
  let numero = 0
  const fechaGlobal = new RegExp(FECHA, 'g')
  for (const { page, linea, text } of lineas) {
    const fechas = [...text.matchAll(fechaGlobal)].map((match) => fecha(match[0])).filter((valor): valor is string => !!valor)
    if (fechas.length >= 2 && fechas[0] < fechas[1]) {
      doc.services.push({
        id: `s-${++numero}`, page, lineas: [linea], origen: text.slice(0, 60), tipoEmpleo: 'dependencia', estado: 'revisar',
        row: { desde: fechas[0], hasta: fechas[1], tipo: 'dependencia', con_aportes: false },
        nota: 'Formato no reconocido: confirmá que son las fechas del servicio y si hubo aportes.',
      })
      continue
    }
    const sinFechas = text.replace(fechaGlobal, ' ')
    const mes = periodoGenerico(sinFechas)
    if (!mes) continue
    const sinPeriodo = sinFechas.replace(/\b\d{1,2}[/-]\d{4}\b|\b\d{4}-\d{2}\b/g, ' ')
    const montos = [...sinPeriodo.matchAll(new RegExp(`(?:^|\\s|\\$)(${IMPORTE})(?=\\s|$)`, 'g'))]
      .map((match) => importe(match[1]))
      .filter((valor): valor is string => !!valor && !esCero(valor))
    if (!montos.length) continue
    doc.payments.push({
      id: `r-${++numero}`, page, lineas: [linea], origen: text.slice(0, 60), tipoEmpleo: 'dependencia', estado: 'revisar',
      row: { periodo: mes, monto: montos[0], tipo: 'dependencia' },
      nota: montos.length > 1
        ? `Formato no reconocido: se tomó el primero de ${montos.length} importes. Confirmá que sea la remuneración sujeta a aportes, sin aguinaldo.`
        : 'Formato no reconocido: confirmá que sea la remuneración sujeta a aportes, sin aguinaldo.',
    })
  }
  if (doc.payments.length || doc.services.length) {
    doc.formato = 'generico'
    doc.avisos.push({ nivel: 'advertencia', texto: 'No es el formato de la Historia Laboral de ANSES: todas las filas quedan para revisar contra el original.' })
  }
}

// --- Entrada ---------------------------------------------------------------------------------------

const marcasAnses = /^(?:resumen (?:de (?:la )?)?historia laboral|aportes en relacion de dependencia (?:anteriores|posteriores)|toda la historia laboral)\b/

/** Lee los renglones de una Historia Laboral. Una fila dudosa nunca queda lista sola. */
export function parseDocumentHistory(lines: readonly DocumentLine[]): HistoryDocument {
  const doc: HistoryDocument = { formato: 'desconocido', ocr: false, empleos: [], services: [], payments: [], omitidas: [], avisos: [] }
  const lineas = lines.flatMap(({ page, text, origen }, linea) => {
    if (origen === 'ocr') doc.ocr = true
    const limpio = limpiar(text)
    return limpio ? [{ page, linea, text: limpio, clave: palabras(limpio) }] : []
  })

  if (lineas.some(({ clave }) => marcasAnses.test(clave))) {
    doc.formato = 'anses'
    leerAnses(lineas, doc)
  } else {
    leerGenerico(lineas, doc)
  }

  if (doc.formato === 'desconocido') {
    doc.avisos.push({ nivel: 'advertencia', texto: 'No encontramos períodos con importes ni fechas de servicios. ¿Es una Historia Laboral o una certificación de servicios? Si es una foto, probá con más luz y la página completa.' })
  }
  doc.ceseSugerido = doc.services
    .filter((servicio) => servicio.estado === 'lista' && servicio.row.con_aportes && !servicio.row.moratoria)
    .map((servicio) => servicio.row.hasta)
    .sort()
    .at(-1)
  if (doc.ocr && (doc.payments.length || doc.services.length)) {
    doc.avisos.unshift({ nivel: 'advertencia', texto: 'Parte del documento se leyó con reconocimiento de texto (OCR): compará los importes con el original antes de agregarlos.' })
  }
  return doc
}
