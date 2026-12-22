import type { DocumentLine } from '../../lib/documentos/tipos'
import { formatPeriodo } from '../../lib/format'
import type { PayInput, ServiceInput } from './caseDraft'
import { normalizarCategoriaSicam, validarVigenciaCategoria } from './catalogoAutonomos'
import { conOrigen, pareceCertificado, type ProcedenciaServicio } from './certificados'

/**
 * Lectura y conciliación local de documentos SICAM (ARCA ex-AFIP) para E2-06 (B47, T11).
 *
 * Reglas de seguridad y precisión previsional:
 * - No extrae ni conserva nombres, CUIL/CUIT, domicilios ni archivos originales.
 * - Diferencia Situación de Revista, Detalle de Deuda/Pagos, categorías, vigencias y beneficios.
 * - Bloquea períodos con deuda impaga, renuncia (Ley 25.321) o prescripción (Ley 14.236) para
 *   que nunca entren como «con aportes» efectivos.
 * - Jamás infiere una renta de referencia monetaria sin fuente verificada.
 */

export type BeneficioSicam =
  | 'ninguno'
  | 'ley_24476'
  | 'ley_27705'
  | 'art_3_24476'
  | 'ley_25321'
  | 'prescripcion_14236'
  | 'otro'

export type EstadoPagoMes =
  | 'pagado'
  | 'regularizado'
  | 'con_deuda'
  | 'pago_parcial'
  | 'condonado'
  | 'sin_detalle'

export type ClasificacionPropuestaSicam =
  | 'listo_aportes'
  | 'listo_moratoria'
  | 'revisar'
  | 'bloqueado_deuda'
  | 'excluido_beneficio'

export const BENEFICIOS_SICAM: Record<BeneficioSicam, string> = {
  ninguno: 'Sin beneficio aplicado',
  ley_24476: 'Moratoria Ley 24.476 (hasta 09/1993)',
  ley_27705: 'Moratoria Ley 27.705 (hasta 03/2012)',
  art_3_24476: 'DDJJ Art. 3° Ley 24.476 (revisar)',
  ley_25321: 'Renuncia Ley 25.321 (excluido)',
  prescripcion_14236: 'Prescripción Ley 14.236 (sin aportes)',
  otro: 'Otro beneficio (revisar)',
}

export const ESTADOS_PAGO_SICAM: Record<EstadoPagoMes, string> = {
  pagado: 'Pagado / acreditado',
  regularizado: 'Regularizado en plan',
  con_deuda: 'Deuda impaga',
  pago_parcial: 'Pago parcial / intereses',
  condonado: 'Renunciado o prescripto',
  sin_detalle: 'Sin detalle de pagos',
}

export const PLANES_MORATORIA_SICAM = {
  '': 'Sin indicar',
  ley_24476: 'Ley 24.476',
  ley_27705: 'Ley 27.705',
  otro: 'Otro plan',
} as const

export const TOPE_LEY_24476 = '1993-09'
export const TOPE_LEY_27705 = '2012-03'

export interface TramoRevistaSicam {
  id: string
  /** Mes inicial (AAAA-MM). */
  desde: string
  /** Mes final (AAAA-MM). */
  hasta: string
  /** Clave o etiqueta normalizada de categoría/actividad. */
  categoria: string
  actividad?: string
  beneficio: BeneficioSicam
  conBaja?: boolean
  origen: 'leido' | 'manual'
  corregido?: boolean
  page?: number
  lineas?: number[]
  leidoOriginal?: {
    desde: string
    hasta: string
    categoria: string
    beneficio: BeneficioSicam
  }
}

export interface RegistroPagoDeudaSicam {
  id: string
  /** Mes inicial (AAAA-MM). */
  desde: string
  /** Mes final (AAAA-MM). */
  hasta: string
  estado: EstadoPagoMes
  /** Solo en memoria mientras dura el cotejo: nunca se persiste en el borrador. */
  saldoDeuda?: string
  intereses?: string
  pagoRegistrado?: string
  plan?: 'ley_24476' | 'ley_27705' | 'otro'
  origen: 'leido' | 'manual'
  corregido?: boolean
  page?: number
  lineas?: number[]
}

export interface LecturaSicam {
  tieneRevista: boolean
  tieneDeudaOPagos: boolean
  formulariosDetectados: ('F.558/A' | 'F.558/B' | 'F.558/C')[]
  revista: TramoRevistaSicam[]
  deudaOPagos: RegistroPagoDeudaSicam[]
  avisos: string[]
}

export interface PropuestaServicioSicam {
  id: string
  desdeMes: string
  hastaMes: string
  /** Fecha ISO del primer día del mes inicial (AAAA-MM-01). */
  desde: string
  /** Fecha ISO del último día real del mes final. */
  hasta: string
  meses: number
  categoria: string
  categoriaEtiqueta: string
  beneficio: BeneficioSicam
  estadoPago: EstadoPagoMes
  clasificacion: ClasificacionPropuestaSicam
  seleccionable: boolean
  seleccionInicial: boolean
  /** true cuando deuda impaga / renuncia / prescripción impide incorporarlo con aportes. */
  soloSinAportes: boolean
  proponeMoratoria?: 'ley_24476' | 'ley_27705'
  origenes: ('leido' | 'manual')[]
  corregido: boolean
  paginas: number[]
  lineas: number[]
  motivos: string[]
  faltantes: string[]
  superposicionDependencia: boolean
  superposicionAutonomo: boolean
  superposicionInterna: boolean
  mesesConRentaCargada: number
  mesesSinRenta: number
}

export interface ContadoresSicam {
  listosAportes: number
  listosMoratoria: number
  paraRevisar: number
  bloqueadosDeuda: number
  excluidosBeneficio: number
  mesesSinRentaTotal: number
  mesesSinRentaPorCategoria: Record<string, number>
  mesesSuperpuestosDependencia: number
  mesesSuperpuestosAutonomo: number
  mesesSuperpuestosInternos: number
  mesesSinRevista: number
  faltaRevista: boolean
  faltaDeudaOPagos: boolean
}

export interface ResultadoConciliacionSicam {
  propuestas: PropuestaServicioSicam[]
  contadores: ContadoresSicam
  resumenFaltantes: string[]
}

// --- Utilidades de texto y períodos --------------------------------------------------------------

const MES_RE = /^(?:19|20)\d{2}-(0[1-9]|1[0-2])$/
const IMPORTE_RE = /\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}/g

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/[’´`′]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const mesAIndice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1
const indiceAMes = (indice: number) => `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`

export function esMesValido(mes: string): boolean {
  return MES_RE.test(mes)
}

export function ultimoDiaDelMes(mes: string): string {
  const anio = Number(mes.slice(0, 4))
  const numeroMes = Number(mes.slice(5, 7))
  const dia = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate()
  return `${mes}-${String(dia).padStart(2, '0')}`
}

export function primerDiaDelMes(mes: string): string {
  return `${mes}-01`
}

export function formatearRangoMeses(desde: string, hasta: string): string {
  if (!desde || !hasta) return 'Período incompleto'
  return desde === hasta ? formatPeriodo(desde) : `${formatPeriodo(desde)} a ${formatPeriodo(hasta)}`
}

function parseImporteANumero(valor: string): number {
  const limpio = valor.trim()
  if (limpio.includes(',')) {
    return Number(limpio.replace(/\./g, '').replace(',', '.'))
  }
  return Number(limpio)
}

function extraerPeriodos(texto: string): string[] {
  const resultado: string[] = []
  const patron = /\b(?:(\d{1,2})[./-])?(\d{1,2})\/((?:19|20)\d{2})\b|\b((?:19|20)\d{2})-(0[1-9]|1[0-2])(?:-(?:\d{2}))?\b/g
  for (const m of texto.matchAll(patron)) {
    if (m[2] && m[3]) {
      const mes = Number(m[2])
      if (mes >= 1 && mes <= 12) resultado.push(`${m[3]}-${String(mes).padStart(2, '0')}`)
    } else if (m[4] && m[5]) {
      resultado.push(`${m[4]}-${m[5]}`)
    }
  }
  return resultado
}

function detectarBeneficio(textoNorm: string): BeneficioSicam {
  if (/\b25\.?321\b|\brenunci/.test(textoNorm)) return 'ley_25321'
  if (/\b14\.?236\b|\bprescrip/.test(textoNorm)) return 'prescripcion_14236'
  if (/\b(?:art(?:iculo)?\.?\s*3|ddjj|declaracion jurada)\b/.test(textoNorm) && /\b24\.?476\b/.test(textoNorm)) {
    return 'art_3_24476'
  }
  if (/\b24\.?476\b/.test(textoNorm)) return 'ley_24476'
  if (/\b27\.?705\b|\bucap\b|\bunidad de pago\b/.test(textoNorm)) return 'ley_27705'
  if (/\bbeneficio\b|\bcondon/.test(textoNorm)) return 'otro'
  return 'ninguno'
}

function detectarPlan(textoNorm: string): RegistroPagoDeudaSicam['plan'] {
  if (/\b24\.?476\b/.test(textoNorm)) return 'ley_24476'
  if (/\b27\.?705\b|\bucap\b|\bunidad de pago\b/.test(textoNorm)) return 'ley_27705'
  if (/\bmoratoria\b|\bplan\b|\bf\.?\s*159\b/.test(textoNorm)) return 'otro'
  return undefined
}

function detectarActividad(textoNorm: string): string | undefined {
  const match = textoNorm.match(/\b(?:cod(?:igo)?\.?\s*(?:act(?:ividad)?\.?\s*)?|act(?:ividad)?\.?\s*)(\d{2,4})\b/)
  return match?.[1]
}

function detectarCategoriaEnLinea(textoOriginal: string, periodoRef: string): string {
  const limpio = textoOriginal
    .replace(/\b(?:19|20)\d{2}-\d{2}(?:-\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}[./-]\d{1,2}\/(?:19|20)\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}\/(?:19|20)\d{2}\b/g, ' ')
    .replace(IMPORTE_RE, ' ')
    .replace(/\b(?:f\.?\s*558\s*\/?\s*[abc]|ley\s*\d{2}\.?\d{3}|art\.?\s*\d+)\b/gi, ' ')

  // 1. Etiqueta explícita de categoría o tabla SICAM
  const explicita = limpio.match(/\b(?:cat(?:egoria)?\.?\s*(?:[a-j]'?|(?:i{1,3}|iv|v)'?|mt[- ]?[a-k]?)|(?:tabla|t)\s*(?:[1-3]|i{1,3})\s*(?:cat\.?\s*)?(?:[a-j]'?|(?:i{1,3}|iv|v)'?))\b/i)
  if (explicita) {
    const norm = normalizarCategoriaSicam(explicita[0], periodoRef)
    if (norm) return norm.clave
  }

  // 2. Monotributo o código SICAM 10..19
  const mono = limpio.match(/\b(?:monotributo(?:\s+(?:cat\.?\s*)?[a-k])?|mt(?:[- ](?:[a-k]|1[0-9]))?|cod(?:igo)?\.?\s*1[0-9])\b/i)
  if (mono) {
    const norm = normalizarCategoriaSicam(mono[0], periodoRef)
    if (norm) return norm.clave
  }

  // 3. Código/categoría suelta entre separadores o columnas (ej. "01/2008 12/2010 II" o "01/1990 12/1992 A'")
  for (const token of limpio.split(/\s+/)) {
    const t = token.replace(/[,;:()[\]]/g, '')
    if (!t || t.length > 6) continue
    if (/^(?:[A-J]|(?:I{1,3}|IV|V))['’´`′]?$/i.test(t) || /^1[0-9]$/.test(t)) {
      // Evitar confundir la preposición «a» ("01/2008 a 12/2010") con la categoría histórica «A»
      if (t === 'a') continue
      const norm = normalizarCategoriaSicam(t, periodoRef)
      if (norm) return norm.clave
    }
  }
  return ''
}

function esLineaIgnorable(textoNorm: string): boolean {
  if (!textoNorm) return true
  if (/\b(?:cuil|cuit|apellido y nombre|razon social|domicilio|fecha de emision|fecha de calculo|fecha de nacimiento|pagina \d+ de \d+|hoja \d+|total deuda|total general|subtotal|firma y sello)\b/.test(textoNorm)) {
    return true
  }
  return false
}

// --- Detección y lectura -------------------------------------------------------------------------

/**
 * Determina si un conjunto de líneas corresponde a una impresión de SICAM (ARCA ex-AFIP),
 * evitando falsos positivos sobre Historia Laboral o Certificación de Servicios (PS 6.2).
 */
export function pareceSicam(lineas: readonly DocumentLine[]): boolean {
  if (!lineas.length) return false
  if (pareceCertificado(lineas) && !lineas.some(({ text }) => /\bsicam\b|\bf\.?\s*558\b/.test(normalizar(text)))) {
    return false
  }
  let tieneDeuda = false
  let tieneContextoAutonomo = false
  for (const { text } of lineas) {
    const s = normalizar(text)
    if (/\bsicam\b/.test(s)) return true
    if (/\bsituacion de revista\b/.test(s)) return true
    if (/\bf\.?\s*558\s*\/?\s*[abc]\b/.test(s)) return true
    if (/\b(?:detalle de deuda|historia de pagos|liquidacion de deuda)\b/.test(s)) tieneDeuda = true
    if (/\b(?:autonomos?|monotributo|categoria|capital|intereses|afip|arca|f\.?\s*558)\b/.test(s)) tieneContextoAutonomo = true
  }
  return tieneDeuda && tieneContextoAutonomo
}

type SeccionSicam = 'general' | 'revista' | 'deuda' | 'pagos'

function clasificarSeccion(textoNorm: string): SeccionSicam | undefined {
  if (/\bsituacion de revista\b/.test(textoNorm)) return 'revista'
  if (/\b(?:detalle de deuda|liquidacion de deuda|obligaciones adeudadas)\b/.test(textoNorm)) return 'deuda'
  if (/\b(?:historia de pagos|pagos registrados|pagos imputados|detalle de pagos|obligaciones regularizadas)\b/.test(textoNorm)) return 'pagos'
  return undefined
}

function clasificarPagoDeuda(textoNorm: string, seccion: SeccionSicam, montos: number[]): EstadoPagoMes {
  if (/\b25\.?321\b|\brenunci|\b14\.?236\b|\bprescrip|\bcondon/.test(textoNorm)) return 'condonado'
  if (/\b(?:moratoria|regularizad|plan de pagos|f\.?\s*159|24\.?476|27\.?705|ucap|unidad de pago)\b/.test(textoNorm)) {
    return 'regularizado'
  }
  if (/\b(?:pago parcial|saldo interes|intereses impagos?|diferencia impaga)\b/.test(textoNorm)) return 'pago_parcial'
  const diceDeuda = /\b(?:adeud|impag|deuda|en mora|sin pago|no registr[ao] pago|pendiente de pago|debe)\b/.test(textoNorm)
  const dicePagado = /\b(?:pagad[oa]|acreditad[oa]|cancelad[oa]|imputad[oa]|sin deuda|abonad[oa])\b/.test(textoNorm)

  if (dicePagado && diceDeuda) return 'pago_parcial'
  if (dicePagado) return 'pagado'

  if (seccion === 'deuda') {
    const tieneMontoPositivo = montos.some((n) => n > 0)
    const soloCero = montos.length > 0 && montos.every((n) => n === 0)
    if (diceDeuda || tieneMontoPositivo) return 'con_deuda'
    if (soloCero) return 'pagado'
    return 'sin_detalle'
  }

  if (seccion === 'pagos') {
    if (diceDeuda) return 'con_deuda'
    return 'pagado'
  }

  if (diceDeuda) return 'con_deuda'
  return 'sin_detalle'
}

/**
 * Extrae tramos de Situación de Revista y registros de Pagos / Deuda desde las líneas leídas.
 * No conserva PII, nombres, CUIL ni nombres de archivo.
 */
export function leerSicam(lineas: readonly DocumentLine[]): LecturaSicam {
  const revista: TramoRevistaSicam[] = []
  const deudaOPagos: RegistroPagoDeudaSicam[] = []
  const formularios = new Set<'F.558/A' | 'F.558/B' | 'F.558/C'>()
  const avisos: string[] = []

  let seccion: SeccionSicam = 'general'
  let vioRevista = false
  let vioDeudaOPagos = false

  for (const [index, { text, page }] of lineas.entries()) {
    const norm = normalizar(text)
    if (/f\.?\s*558\s*\/?\s*a\b/.test(norm)) formularios.add('F.558/A')
    if (/f\.?\s*558\s*\/?\s*b\b/.test(norm)) formularios.add('F.558/B')
    if (/f\.?\s*558\s*\/?\s*c\b/.test(norm)) formularios.add('F.558/C')

    const nuevaSeccion = clasificarSeccion(norm)
    if (nuevaSeccion) {
      seccion = nuevaSeccion
      if (nuevaSeccion === 'revista') vioRevista = true
      if (nuevaSeccion === 'deuda' || nuevaSeccion === 'pagos') vioDeudaOPagos = true
      // Si el renglón es solo título de sección sin períodos, continuar
      if (extraerPeriodos(text).length === 0) continue
    }

    if (esLineaIgnorable(norm)) continue

    const periodos = extraerPeriodos(text)
    if (periodos.length === 0) continue

    const beneficio = detectarBeneficio(norm)
    const montosTextuales = [...text.matchAll(IMPORTE_RE)].map((m) => m[0])
    const montosNumericos = montosTextuales.map(parseImporteANumero).filter((n) => Number.isFinite(n))

    const pareceFilaRevista = seccion === 'revista'
      || (seccion === 'general' && periodos.length >= 2 && (Boolean(detectarCategoriaEnLinea(text, periodos[0])) || beneficio !== 'ninguno'))

    const pareceFilaDeudaOPago = seccion === 'deuda' || seccion === 'pagos'
      || (seccion === 'general' && /\b(?:pagad|acreditad|cancelad|adeud|impag|deuda|saldo|capital|intereses|moratoria|regularizad)\b/.test(norm))

    if (pareceFilaRevista && !((seccion === 'deuda' || seccion === 'pagos'))) {
      const desde = periodos[0]
      const hasta = periodos[1] ?? periodos[0]
      if (!esMesValido(desde) || !esMesValido(hasta) || desde > hasta) continue
      const categoria = detectarCategoriaEnLinea(text, desde)
      const actividad = detectarActividad(norm)
      const conBaja = /\b(?:baja|cese)\b/.test(norm)
      vioRevista = true
      revista.push({
        id: `rev-${index + 1}`,
        desde,
        hasta,
        categoria,
        ...(actividad ? { actividad } : {}),
        beneficio,
        ...(conBaja ? { conBaja: true } : {}),
        origen: 'leido',
        page,
        lineas: [index],
        leidoOriginal: { desde, hasta, categoria, beneficio },
      })
      continue
    }

    if (pareceFilaDeudaOPago) {
      const desde = periodos[0]
      const hasta = periodos[1] ?? periodos[0]
      if (!esMesValido(desde) || !esMesValido(hasta) || desde > hasta) continue
      const estado = clasificarPagoDeuda(norm, seccion, montosNumericos)
      if (estado === 'sin_detalle' && seccion === 'general') continue
      vioDeudaOPagos = true
      const plan = detectarPlan(norm)
      const registro: RegistroPagoDeudaSicam = {
        id: `pay-${index + 1}`,
        desde,
        hasta,
        estado,
        ...(plan ? { plan } : {}),
        ...(estado === 'con_deuda' || estado === 'pago_parcial'
          ? { saldoDeuda: montosTextuales.at(-1) }
          : estado === 'pagado' && montosTextuales.length > 0
            ? { pagoRegistrado: montosTextuales[0] }
            : {}),
        origen: 'leido',
        page,
        lineas: [index],
      }
      deudaOPagos.push(registro)
    }
  }

  if (!vioRevista && revista.length === 0) {
    avisos.push('No se detectó la Situación de Revista en este archivo. Podés sumarla con otro PDF/foto o cargarla en la pestaña correspondiente.')
  }
  if (!vioDeudaOPagos && deudaOPagos.length === 0) {
    avisos.push('No se detectó el Detalle de Deuda ni la Historia de Pagos. Sin ese documento, los períodos quedan para revisar.')
  }

  return {
    tieneRevista: vioRevista || revista.length > 0,
    tieneDeudaOPagos: vioDeudaOPagos || deudaOPagos.length > 0,
    formulariosDetectados: [...formularios],
    revista,
    deudaOPagos,
    avisos,
  }
}

/**
 * Combina dos lecturas SICAM (por ejemplo, Situación de Revista en un PDF y Detalle de Deuda en otro),
 * ajustando los números de página y los índices de línea del segundo documento.
 */
export function combinarLecturasSicam(
  base: LecturaSicam,
  extra: LecturaSicam,
  desplazamientoPagina: number,
  desplazamientoLinea: number,
): LecturaSicam {
  const moverPagina = (page?: number) => (page ? page + desplazamientoPagina : undefined)
  const moverLineas = (lineas?: number[]) => lineas?.map((i) => i + desplazamientoLinea)

  const revistaExtra = extra.revista.map((item, i) => ({
    ...item,
    id: `rev-x-${desplazamientoLinea}-${i + 1}`,
    page: moverPagina(item.page),
    lineas: moverLineas(item.lineas),
  }))
  const deudaExtra = extra.deudaOPagos.map((item, i) => ({
    ...item,
    id: `pay-x-${desplazamientoLinea}-${i + 1}`,
    page: moverPagina(item.page),
    lineas: moverLineas(item.lineas),
  }))

  const formularios = [...new Set([...base.formulariosDetectados, ...extra.formulariosDetectados])]
  const tieneRevista = base.tieneRevista || extra.tieneRevista || revistaExtra.length > 0
  const tieneDeudaOPagos = base.tieneDeudaOPagos || extra.tieneDeudaOPagos || deudaExtra.length > 0
  const avisos: string[] = []
  if (!tieneRevista) avisos.push('Falta cargar la Situación de Revista (PDF, foto o transcripción manual).')
  if (!tieneDeudaOPagos) avisos.push('Falta cargar el Detalle de Deuda o la Historia de Pagos para verificar qué meses tienen aportes.')

  return {
    tieneRevista,
    tieneDeudaOPagos,
    formulariosDetectados: formularios,
    revista: [...base.revista, ...revistaExtra],
    deudaOPagos: [...base.deudaOPagos, ...deudaExtra],
    avisos,
  }
}

// --- Conciliación mes a mes ----------------------------------------------------------------------

const PRIORIDAD_PAGO: Record<EstadoPagoMes, number> = {
  sin_detalle: 0,
  condonado: 1,
  pagado: 2,
  regularizado: 3,
  pago_parcial: 4,
  con_deuda: 5,
}

function combinarEstadoPago(actual: EstadoPagoMes, nuevo: EstadoPagoMes): EstadoPagoMes {
  if ((actual === 'pagado' && nuevo === 'con_deuda') || (actual === 'con_deuda' && nuevo === 'pagado')) {
    return 'pago_parcial'
  }
  return PRIORIDAD_PAGO[nuevo] >= PRIORIDAD_PAGO[actual] ? nuevo : actual
}

interface MesConciliado {
  indice: number
  mes: string
  categoria: string
  categoriaEtiqueta: string
  beneficio: BeneficioSicam
  estadoPago: EstadoPagoMes
  plan?: RegistroPagoDeudaSicam['plan']
  clasificacion: ClasificacionPropuestaSicam
  proponeMoratoria?: 'ley_24476' | 'ley_27705'
  soloSinAportes: boolean
  origenes: ('leido' | 'manual')[]
  corregido: boolean
  paginas: number[]
  lineas: number[]
  motivos: string[]
  faltantes: string[]
  superposicionDependencia: boolean
  superposicionAutonomo: boolean
  superposicionInterna: boolean
  tieneRentaCargada: boolean
  sinRevista: boolean
}

function mesesCubiertosPorServicios(servicios: readonly ServiceInput[]) {
  const dependencia = new Set<number>()
  const autonomo = new Set<number>()
  for (const s of servicios) {
    if (!/^(?:19|20)\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(s.desde)) continue
    if (!/^(?:19|20)\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(s.hasta)) continue
    const desde = mesAIndice(s.desde.slice(0, 7))
    const hasta = mesAIndice(s.hasta.slice(0, 7))
    if (desde > hasta) continue
    const destino = s.tipo === 'autonomo' ? autonomo : dependencia
    for (let m = desde; m <= hasta; m += 1) destino.add(m)
  }
  return { dependencia, autonomo }
}

function mesesConRentaAutonoma(remuneraciones: readonly PayInput[]) {
  const cargados = new Set<number>()
  for (const p of remuneraciones) {
    if (p.tipo === 'autonomo' && esMesValido(p.periodo) && typeof p.monto === 'string' && p.monto.trim() !== '') {
      cargados.add(mesAIndice(p.periodo))
    }
  }
  return cargados
}

export function conciliarSicam(
  revista: readonly TramoRevistaSicam[],
  deudaOPagos: readonly RegistroPagoDeudaSicam[],
  serviciosExistentes: readonly ServiceInput[],
  remuneracionesExistentes: readonly PayInput[],
): ResultadoConciliacionSicam {
  const porMesRevista = new Map<number, TramoRevistaSicam[]>()
  for (const tramo of revista) {
    if (!esMesValido(tramo.desde) || !esMesValido(tramo.hasta) || tramo.desde > tramo.hasta) continue
    const inicio = mesAIndice(tramo.desde)
    const fin = mesAIndice(tramo.hasta)
    for (let m = inicio; m <= fin; m += 1) {
      const lista = porMesRevista.get(m) ?? []
      lista.push(tramo)
      porMesRevista.set(m, lista)
    }
  }

  const porMesPago = new Map<number, RegistroPagoDeudaSicam[]>()
  for (const reg of deudaOPagos) {
    if (!esMesValido(reg.desde) || !esMesValido(reg.hasta) || reg.desde > reg.hasta) continue
    const inicio = mesAIndice(reg.desde)
    const fin = mesAIndice(reg.hasta)
    for (let m = inicio; m <= fin; m += 1) {
      const lista = porMesPago.get(m) ?? []
      lista.push(reg)
      porMesPago.set(m, lista)
    }
  }

  const existentes = mesesCubiertosPorServicios(serviciosExistentes)
  const rentasCargadas = mesesConRentaAutonoma(remuneracionesExistentes)
  const indicesMeses = [...new Set([...porMesRevista.keys(), ...porMesPago.keys()])].sort((a, b) => a - b)

  const conciliados: MesConciliado[] = indicesMeses.map((indice) => {
    const mes = indiceAMes(indice)
    const filasRevista = porMesRevista.get(indice) ?? []
    const filasPago = porMesPago.get(indice) ?? []
    const sinRevista = filasRevista.length === 0
    const superposicionInterna = filasRevista.length > 1
    const principal = filasRevista[0]

    const categoriaRaw = principal?.categoria ?? ''
    const cat = categoriaRaw ? normalizarCategoriaSicam(categoriaRaw, mes) : null
    const categoria = cat?.clave ?? categoriaRaw
    const categoriaEtiqueta = cat?.etiqueta ?? (categoriaRaw || 'Sin categoría')
    const beneficio: BeneficioSicam = principal?.beneficio ?? 'ninguno'

    // Precedencia conservadora de pagos/deuda
    let estadoPago: EstadoPagoMes = 'sin_detalle'
    let plan: RegistroPagoDeudaSicam['plan']
    for (const reg of filasPago) {
      estadoPago = combinarEstadoPago(estadoPago, reg.estado)
      if (!plan && reg.plan) plan = reg.plan
      if (reg.plan === 'ley_24476') plan = 'ley_24476'
    }

    const alertasMes = sinRevista
      ? []
      : validarVigenciaCategoria(cat, mes, mes)
    const alertasCruce = !sinRevista && cat?.ambiguaCon2007 && principal && principal.desde < '2007-03' && principal.hasta >= '2007-03'
      ? validarVigenciaCategoria(cat, principal.desde, principal.hasta)
      : []
    const alertasVigencia = [...alertasMes, ...alertasCruce.filter((a) => !alertasMes.some((m) => m.codigo === a.codigo))]
    const tieneErrorVigencia = alertasVigencia.some((a) => a.nivel === 'advertencia')

    const superposicionDependencia = existentes.dependencia.has(indice)
    const superposicionAutonomo = existentes.autonomo.has(indice)
    const tieneRentaCargada = rentasCargadas.has(indice)

    const motivos: string[] = []
    const faltantes: string[] = []
    let clasificacion: ClasificacionPropuestaSicam = 'revisar'
    let proponeMoratoria: 'ley_24476' | 'ley_27705' | undefined
    let soloSinAportes = false

    const moratoriaCandidata: 'ley_24476' | 'ley_27705' | undefined =
      beneficio === 'ley_24476' || beneficio === 'ley_27705'
        ? beneficio
        : plan === 'ley_24476' || plan === 'ley_27705'
          ? plan
          : undefined

    const moratoriaFueraTope =
      (moratoriaCandidata === 'ley_24476' && mes > TOPE_LEY_24476)
      || (moratoriaCandidata === 'ley_27705' && mes > TOPE_LEY_27705)

    // Determinación estricta de clasificación
    if (beneficio === 'ley_25321') {
      clasificacion = 'excluido_beneficio'
      soloSinAportes = true
      motivos.push('Renuncia aplicada (Ley 25.321): no computa como servicio con aportes.')
    } else if (beneficio === 'prescripcion_14236') {
      clasificacion = 'excluido_beneficio'
      soloSinAportes = true
      motivos.push('Prescripción liberatoria (Art. 16 Ley 14.236): libera deuda pero no acredita aportes.')
    } else if (estadoPago === 'con_deuda') {
      clasificacion = 'bloqueado_deuda'
      soloSinAportes = true
      motivos.push('Deuda impaga en Detalle de Deuda.')
      faltantes.push('Regularizar deuda (pago o moratoria) o aplicar renuncia/prescripción. Solo puede incorporarse sin aportes.')
    } else if (moratoriaCandidata) {
      proponeMoratoria = moratoriaCandidata
      if (moratoriaFueraTope) {
        clasificacion = 'revisar'
        motivos.push(`Período posterior al tope normativo de ${moratoriaCandidata === 'ley_24476' ? '09/1993 (Ley 24.476)' : '03/2012 (Ley 27.705)'}.`)
        faltantes.push('Verificar en el original de SICAM el régimen de regularización.')
      } else if (sinRevista) {
        clasificacion = 'revisar'
        motivos.push('Regularizado en plan sin Situación de Revista asociada.')
        faltantes.push('Cargar o verificar la Situación de Revista del período.')
      } else if (superposicionAutonomo || superposicionInterna || tieneErrorVigencia) {
        clasificacion = 'revisar'
        if (tieneErrorVigencia) motivos.push(...alertasVigencia.map((a) => a.mensaje))
      } else {
        clasificacion = 'listo_moratoria'
        motivos.push(`Regularizado por ${moratoriaCandidata === 'ley_24476' ? 'Ley 24.476' : 'Ley 27.705'}.`)
      }
    } else if (sinRevista) {
      clasificacion = 'revisar'
      motivos.push('Figura en pagos/deuda pero falta en Situación de Revista.')
      faltantes.push('Confirmar el tramo y la categoría en la Situación de Revista.')
    } else if (beneficio === 'art_3_24476' || beneficio === 'otro') {
      clasificacion = 'revisar'
      motivos.push(
        beneficio === 'art_3_24476'
          ? 'DDJJ Art. 3° Ley 24.476: requiere validación profesional según fecha de cese y tope de años.'
          : 'Beneficio SICAM no estándar: revisar su alcance previsional.',
      )
      faltantes.push('Confirmar si computa para requisitos o si corresponde excluirlo.')
    } else if (estadoPago === 'pago_parcial') {
      clasificacion = 'revisar'
      motivos.push('Pago parcial o saldo de intereses impagos.')
      faltantes.push('Confirmar en SICAM si el período queda regularizado o debe excluirse.')
    } else if (estadoPago === 'sin_detalle') {
      clasificacion = 'revisar'
      motivos.push('Falta Detalle de Deuda o Historia de Pagos para este período.')
      faltantes.push('Sumar el Detalle de Deuda o Historia de Pagos de SICAM.')
    } else if (estadoPago === 'condonado') {
      clasificacion = 'excluido_beneficio'
      soloSinAportes = true
      motivos.push('Marcado como condonado, renunciado o prescripto en deuda/pagos.')
    } else if (tieneErrorVigencia || superposicionAutonomo || superposicionInterna) {
      clasificacion = 'revisar'
      if (tieneErrorVigencia) motivos.push(...alertasVigencia.map((a) => a.mensaje))
    } else if (estadoPago === 'pagado') {
      clasificacion = 'listo_aportes'
      motivos.push('En Situación de Revista y con pago acreditado.')
    } else if (estadoPago === 'regularizado') {
      clasificacion = 'revisar'
      motivos.push('Regularizado en plan sin régimen identificado (Ley 24.476 o 27.705).')
      faltantes.push('Indicá manualmente si corresponde a Ley 24.476 o Ley 27.705.')
    }

    if (superposicionInterna) {
      motivos.push('Hay más de un tramo superpuesto en la Situación de Revista.')
    }
    if (superposicionAutonomo) {
      motivos.push('Se superpone con un servicio autónomo ya cargado en el caso (posible duplicado).')
    }
    if (superposicionDependencia) {
      motivos.push('Simultáneo con relación de dependencia ya cargada (revisar cómputo mixto art. 24 inc. c).')
    }

    // Invariante: períodos autónomos efectivos (no moratoria) sin renta cargada -> nunca inferir.
    const requiereRenta = (clasificacion === 'listo_aportes' || (clasificacion === 'revisar' && !proponeMoratoria && estadoPago !== 'con_deuda'))
      && beneficio === 'ninguno'
    if (requiereRenta && !tieneRentaCargada) {
      faltantes.push(`Falta cargar la renta de referencia vigente al cese${categoria ? ` (cat. ${categoria})` : ''}.`)
    }

    const origenesSet = new Set<'leido' | 'manual'>()
    const paginasSet = new Set<number>()
    const lineasSet = new Set<number>()
    let corregido = false
    for (const item of [...filasRevista, ...filasPago]) {
      origenesSet.add(item.origen)
      if (item.corregido) corregido = true
      if (item.page) paginasSet.add(item.page)
      for (const l of item.lineas ?? []) lineasSet.add(l)
    }

    return {
      indice,
      mes,
      categoria,
      categoriaEtiqueta,
      beneficio,
      estadoPago,
      plan,
      clasificacion,
      proponeMoratoria,
      soloSinAportes,
      origenes: [...origenesSet],
      corregido,
      paginas: [...paginasSet].sort((a, b) => a - b),
      lineas: [...lineasSet].sort((a, b) => a - b),
      motivos: [...new Set(motivos)],
      faltantes: [...new Set(faltantes)],
      superposicionDependencia,
      superposicionAutonomo,
      superposicionInterna,
      tieneRentaCargada,
      sinRevista,
    }
  })

  // Agrupar meses consecutivos con estado conciliado homogéneo
  const propuestas: (PropuestaServicioSicam & { _clave: string })[] = []
  const claveAgrupacion = (m: MesConciliado) => [
    m.categoria,
    m.beneficio,
    m.estadoPago,
    m.clasificacion,
    m.proponeMoratoria ?? '',
    m.soloSinAportes ? '1' : '0',
    m.superposicionDependencia ? 'D' : '',
    m.superposicionAutonomo ? 'A' : '',
    m.superposicionInterna ? 'I' : '',
    m.sinRevista ? 'SR' : '',
  ].join('|')

  for (const m of conciliados) {
    const ultimo = propuestas.at(-1)
    const mismaClave = ultimo && ultimo._clave === claveAgrupacion(m) && mesAIndice(ultimo.hastaMes) === m.indice - 1
    if (mismaClave) {
      ultimo.hastaMes = m.mes
      ultimo.hasta = ultimoDiaDelMes(m.mes)
      ultimo.meses += 1
      ultimo.corregido = ultimo.corregido || m.corregido
      ultimo.origenes = [...new Set([...ultimo.origenes, ...m.origenes])]
      ultimo.paginas = [...new Set([...ultimo.paginas, ...m.paginas])].sort((a, b) => a - b)
      ultimo.lineas = [...new Set([...ultimo.lineas, ...m.lineas])].sort((a, b) => a - b)
      ultimo.motivos = [...new Set([...ultimo.motivos, ...m.motivos])]
      ultimo.faltantes = [...new Set([...ultimo.faltantes, ...m.faltantes])]
      ultimo.mesesConRentaCargada += m.tieneRentaCargada ? 1 : 0
      ultimo.mesesSinRenta += m.tieneRentaCargada ? 0 : (m.proponeMoratoria || m.soloSinAportes ? 0 : 1)
    } else {
      const clave = claveAgrupacion(m)
      const sinRenta = m.tieneRentaCargada ? 0 : (m.proponeMoratoria || m.soloSinAportes ? 0 : 1)
      const nueva = {
        id: `sicam-${propuestas.length + 1}`,
        desdeMes: m.mes,
        hastaMes: m.mes,
        desde: primerDiaDelMes(m.mes),
        hasta: ultimoDiaDelMes(m.mes),
        meses: 1,
        categoria: m.categoria,
        categoriaEtiqueta: m.categoriaEtiqueta,
        beneficio: m.beneficio,
        estadoPago: m.estadoPago,
        clasificacion: m.clasificacion,
        seleccionable: true,
        seleccionInicial: m.clasificacion === 'listo_aportes' || m.clasificacion === 'listo_moratoria',
        soloSinAportes: m.soloSinAportes,
        ...(m.proponeMoratoria ? { proponeMoratoria: m.proponeMoratoria } : {}),
        origenes: m.origenes,
        corregido: m.corregido,
        paginas: m.paginas,
        lineas: m.lineas,
        motivos: m.motivos,
        faltantes: m.faltantes,
        superposicionDependencia: m.superposicionDependencia,
        superposicionAutonomo: m.superposicionAutonomo,
        superposicionInterna: m.superposicionInterna,
        mesesConRentaCargada: m.tieneRentaCargada ? 1 : 0,
        mesesSinRenta: sinRenta,
        _clave: clave,
      }
      propuestas.push(nueva)
    }
  }

  // Contadores y resumen de qué falta para usar el período
  const mesesSinRentaPorCategoria: Record<string, number> = {}
  let mesesSinRentaTotal = 0
  let mesesSuperpuestosDependencia = 0
  let mesesSuperpuestosAutonomo = 0
  let mesesSuperpuestosInternos = 0
  let mesesSinRevista = 0

  for (const m of conciliados) {
    if (m.sinRevista) mesesSinRevista += 1
    if (m.superposicionDependencia) mesesSuperpuestosDependencia += 1
    if (m.superposicionAutonomo) mesesSuperpuestosAutonomo += 1
    if (m.superposicionInterna) mesesSuperpuestosInternos += 1
    const aplicaRenta = !m.proponeMoratoria && !m.soloSinAportes
      && (m.clasificacion === 'listo_aportes' || m.clasificacion === 'revisar')
      && m.beneficio === 'ninguno'
    if (aplicaRenta && !m.tieneRentaCargada) {
      mesesSinRentaTotal += 1
      const key = m.categoria || 'Sin categoría'
      mesesSinRentaPorCategoria[key] = (mesesSinRentaPorCategoria[key] ?? 0) + 1
    }
  }

  const contadores: ContadoresSicam = {
    listosAportes: propuestas.filter((p) => p.clasificacion === 'listo_aportes').length,
    listosMoratoria: propuestas.filter((p) => p.clasificacion === 'listo_moratoria').length,
    paraRevisar: propuestas.filter((p) => p.clasificacion === 'revisar').length,
    bloqueadosDeuda: propuestas.filter((p) => p.clasificacion === 'bloqueado_deuda').length,
    excluidosBeneficio: propuestas.filter((p) => p.clasificacion === 'excluido_beneficio').length,
    mesesSinRentaTotal,
    mesesSinRentaPorCategoria,
    mesesSuperpuestosDependencia,
    mesesSuperpuestosAutonomo,
    mesesSuperpuestosInternos,
    mesesSinRevista,
    faltaRevista: revista.length === 0,
    faltaDeudaOPagos: deudaOPagos.length === 0,
  }

  const resumenFaltantes: string[] = []
  if (contadores.faltaRevista) {
    resumenFaltantes.push('Falta la Situación de Revista: cargala para conocer tramos, categorías y beneficios.')
  }
  if (contadores.faltaDeudaOPagos && revista.length > 0) {
    resumenFaltantes.push('Falta el Detalle de Deuda o la Historia de Pagos: sin él, ningún período se da por pagado.')
  }
  if (contadores.bloqueadosDeuda > 0) {
    resumenFaltantes.push(
      `Hay ${contadores.bloqueadosDeuda} ${contadores.bloqueadosDeuda === 1 ? 'tramo con deuda impaga' : 'tramos con deuda impaga'}: no pueden computarse con aportes sin regularización o beneficio.`,
    )
  }
  if (mesesSinRentaTotal > 0) {
    const detalleCats = Object.entries(mesesSinRentaPorCategoria)
      .map(([cat, n]) => `${cat} (${n})`)
      .join(', ')
    resumenFaltantes.push(
      `Faltan rentas de referencia al cese para ${mesesSinRentaTotal} ${mesesSinRentaTotal === 1 ? 'mes autónomo' : 'meses autónomos'} (${detalleCats}). Iusia no las infiere sin fuente.`,
    )
  }
  if (mesesSuperpuestosAutonomo > 0) {
    resumenFaltantes.push(`Hay ${mesesSuperpuestosAutonomo} ${mesesSuperpuestosAutonomo === 1 ? 'mes superpuesto' : 'meses superpuestos'} con un servicio autónomo ya cargado en el caso.`)
  }
  if (mesesSuperpuestosDependencia > 0) {
    resumenFaltantes.push(`Hay ${mesesSuperpuestosDependencia} ${mesesSuperpuestosDependencia === 1 ? 'mes simultáneo' : 'meses simultáneos'} con relación de dependencia en el caso.`)
  }
  if (mesesSuperpuestosInternos > 0) {
    resumenFaltantes.push(`Hay ${mesesSuperpuestosInternos} ${mesesSuperpuestosInternos === 1 ? 'mes con tramos superpuestos' : 'meses con tramos superpuestos'} dentro de la Situación de Revista.`)
  }

  return {
    propuestas: propuestas.map((p) => {
      const limpio = { ...p } as PropuestaServicioSicam & { _clave?: string }
      delete limpio._clave
      return limpio
    }),
    contadores,
    resumenFaltantes,
  }
}

// --- Conversión a servicios del borrador (sin inferir rentas) ------------------------------------

function mapearBeneficioProcedencia(beneficio: BeneficioSicam): ProcedenciaServicio['origen']['beneficio'] {
  return beneficio === 'ninguno' ? undefined : beneficio
}

function mapearEstadoPagoProcedencia(estado: EstadoPagoMes): ProcedenciaServicio['origen']['estado_pago'] {
  if (estado === 'sin_detalle') return 'sin_verificar'
  if (estado === 'condonado') return 'sin_deuda'
  return estado
}

/**
 * Convierte las propuestas confirmadas por la persona en `ServiceInput[]` con `procedencia` SICAM.
 * Nunca crea remuneraciones ni permite que deuda impaga, renuncia o prescripción entren con aportes.
 */
export function aplicarPropuestasSicam(
  propuestas: readonly PropuestaServicioSicam[],
  documentoNumero: number,
): ServiceInput[] {
  return propuestas.map((p) => {
    const esBloqueado = p.soloSinAportes
      || p.clasificacion === 'bloqueado_deuda'
      || p.clasificacion === 'excluido_beneficio'
      || p.beneficio === 'ley_25321'
      || p.beneficio === 'prescripcion_14236'
      || p.estadoPago === 'con_deuda'

    const conAportes = !esBloqueado && (
      p.clasificacion === 'listo_aportes'
      || p.clasificacion === 'listo_moratoria'
      || (p.clasificacion === 'revisar' && p.estadoPago !== 'con_deuda')
    )

    const moratoria = !esBloqueado && Boolean(p.proponeMoratoria)
    const beneficio = mapearBeneficioProcedencia(p.beneficio)
    const estadoPago = mapearEstadoPagoProcedencia(p.estadoPago)
    const transcrito = p.origenes.every((o) => o === 'manual')

    const origen: ProcedenciaServicio['origen'] = {
      fuente: 'sicam',
      documento: documentoNumero,
      ...(p.paginas.length > 0 ? { paginas: p.paginas } : {}),
      ...(transcrito ? { transcrito: true } : {}),
      ...(p.corregido ? { corregido: true } : {}),
      ...(p.categoria ? { categoria: p.categoria.slice(0, 24) } : {}),
      ...(beneficio ? { beneficio } : {}),
      ...(estadoPago ? { estado_pago: estadoPago } : {}),
    }

    return conOrigen({
      desde: p.desde,
      hasta: p.hasta,
      tipo: 'autonomo' as const,
      con_aportes: conAportes,
      ...(moratoria && p.proponeMoratoria
        ? { moratoria: true as const, regimen_moratoria: p.proponeMoratoria }
        : {}),
    }, origen)
  })
}
