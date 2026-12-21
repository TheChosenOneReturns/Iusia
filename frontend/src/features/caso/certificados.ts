import { z } from 'zod'
import { contractDate } from '../../lib/contractFields'
import type { DocumentLine } from '../../lib/documentos/tipos'
import { formatIsoDate } from '../../lib/format'
import type { ServiceInput } from './caseDraft'
import type { FilaDocumento } from './documentHistory'

const fuentes = {
  historia: 'Historia Laboral de ANSES', documento: 'Documento revisado', certificado: 'Certificación de servicios',
  sicam: 'SICAM (ARCA)', planilla: 'Planilla de servicios', manual: 'Carga manual', moratoria: 'Plan de moratoria',
  anterior: 'Origen sin registrar',
}
const beneficiosProcedencia = {
  ley_24476: 'Ley 24.476',
  ley_27705: 'Ley 27.705',
  art_3_24476: 'Art. 3° Ley 24.476',
  ley_25321: 'Renuncia Ley 25.321',
  prescripcion_14236: 'Prescripción Ley 14.236',
  otro: 'Otro beneficio',
}
const estadosPagoProcedencia = {
  pagado: 'Pagos verificados',
  regularizado: 'Regularizado',
  sin_deuda: 'Sin deuda',
  con_deuda: 'Deuda impaga',
  pago_parcial: 'Pago parcial',
  sin_verificar: 'Sin detalle de pagos',
}
const tramo = z.object({ desde: z.string(), hasta: z.string() })
const referencia = z.object({
  fuente: z.enum(['historia', 'documento', 'certificado', 'sicam', 'planilla', 'manual', 'moratoria', 'anterior']),
  documento: z.number().int().positive().optional(),
  paginas: z.array(z.number().int().positive()).optional(),
  transcrito: z.boolean().optional(),
  corregido: z.boolean().optional(),
  categoria: z.string().max(24).optional(),
  beneficio: z.enum(['ley_24476', 'ley_27705', 'art_3_24476', 'ley_25321', 'prescripcion_14236', 'otro']).optional(),
  estado_pago: z.enum(['pagado', 'regularizado', 'sin_deuda', 'con_deuda', 'pago_parcial', 'sin_verificar']).optional(),
})
const cotejo = z.object({
  fecha: z.string().datetime(), accion: z.enum(['conservar', 'usar', 'agregar']),
  anterior: tramo.extend({ origen: referencia, editado: z.boolean() }).optional(),
  certificado: tramo.extend({ origen: referencia }),
  leido: tramo.optional(),
})
const esquema = z.object({
  version: z.literal(1), origen: referencia,
  inicial: tramo.extend({ tipo: z.string().optional(), con_aportes: z.boolean().optional() }),
  cotejos: z.array(cotejo),
})
export type ProcedenciaServicio = z.infer<typeof esquema>
export type Servicio = ServiceInput & { id: number }
export type Periodo = z.infer<typeof tramo>
export type Candidato = Periodo & { page: number; lineas: number[] }
export type Resolucion = {
  accion: 'conservar' | 'usar' | 'agregar'
  id?: number
  periodo: Periodo
  pagina?: number
  leido?: Periodo
  nuevo?: Pick<ServiceInput, 'tipo' | 'con_aportes'>
}

type DatosServicio = Pick<ServiceInput, 'desde' | 'hasta' | 'tipo' | 'con_aportes'>

function datos(s: DatosServicio) {
  return { desde: s.desde, hasta: s.hasta, tipo: s.tipo, con_aportes: s.con_aportes }
}

export function procedencia(s: ServiceInput) {
  const r = esquema.safeParse(s.procedencia)
  if (r.success) return r.data
  return { version: 1, origen: { fuente: 'anterior' }, inicial: datos(s), cotejos: [] } satisfies ProcedenciaServicio
}

export function editado(s: ServiceInput) {
  const { inicial, origen } = procedencia(s)
  if (origen.fuente === 'manual') return false
  return inicial.desde !== s.desde || inicial.hasta !== s.hasta || inicial.tipo !== s.tipo || inicial.con_aportes !== s.con_aportes
}

export function conOrigen<T extends DatosServicio>(s: T, origen: ProcedenciaServicio['origen']): T & { procedencia: ProcedenciaServicio } {
  return { ...s, procedencia: { version: 1, origen, inicial: datos(s), cotejos: [] } }
}

export function siguienteDocumento(servicios: readonly ServiceInput[]) {
  let max = 0
  for (const s of servicios) {
    const p = procedencia(s)
    max = Math.max(max, p.origen.documento ?? 0)
    for (const c of p.cotejos) max = Math.max(max, c.certificado.origen.documento ?? 0)
  }
  return max + 1
}

export function desdeHistoria(filas: FilaDocumento<ServiceInput>[], documento: number, lineas: readonly DocumentLine[], anses: boolean) {
  return filas.map((fila) => conOrigen(fila.row, {
    fuente: anses ? 'historia' : 'documento', documento,
    paginas: [...new Set([fila.page, ...fila.lineas.flatMap((i) => lineas[i]?.page ?? [])])].sort((a, b) => a - b),
  }))
}

export function textoFuente(r: ProcedenciaServicio['origen']) {
  return [
    fuentes[r.fuente],
    r.documento && 'doc. ' + r.documento,
    r.categoria && 'cat. ' + r.categoria,
    r.beneficio && beneficiosProcedencia[r.beneficio],
    r.estado_pago && estadosPagoProcedencia[r.estado_pago],
    r.paginas?.length && 'pág. ' + r.paginas.join(', '),
    r.transcrito && 'Transcripción manual',
    r.corregido && 'Lectura corregida',
  ].filter(Boolean).join(' · ')
}
export function fechas(t: Periodo) {
  return (t.desde ? formatIsoDate(t.desde) : 'Sin inicio') + ' al ' + (t.hasta ? formatIsoDate(t.hasta) : 'sin fin')
}

export function valido(t: Periodo) {
  return contractDate.safeParse(t.desde).success && contractDate.safeParse(t.hasta).success && t.desde <= t.hasta
}
export function coinciden(a: Periodo, b: Periodo) {
  return a.desde === b.desde && a.hasta === b.hasta
}
export function superpuestos(a: Periodo, b: Periodo) {
  return valido(a) && valido(b) && a.desde <= b.hasta && b.desde <= a.hasta
}

/** Tramos explícitos. No se elige una fecha de nacimiento, emisión o interrupción como servicio. */
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const pareceCertificado = (lineas: readonly DocumentLine[]) =>
  lineas.some(({ text }) => /\b(?:certifica(?:cion|do) de servicios|p\.?\s*s\.?\s*6[.,]2)\b/.test(normalizar(text)))

function extraerFechas(text: string) {
  const patron = /\b(?:(\d{4})[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})(?:[./-]|\s+)(\d{1,2})(?:[./-]|\s+)(\d{4}))\b/g
  return [...text.matchAll(patron)].map((m) => [m[1] ?? m[6], (m[2] ?? m[5]).padStart(2, '0'), (m[3] ?? m[4]).padStart(2, '0')].join('-'))
}

export function leerCertificado(lineas: readonly DocumentLine[]): Candidato[] {
  const resultado: Candidato[] = []
  let tabla = false
  let interrupciones = false
  let inicio: { fecha: string; linea: number } | undefined
  for (const [i, { text, page }] of lineas.entries()) {
    if (lineas[i - 1]?.page !== page) { tabla = false; inicio = undefined }
    const s = normalizar(text)
    if (/interrupci|licencia/.test(s)) interrupciones = true
    else if (/caracter de los servicios|servicios prestados|periodos? (?:de servicios|trabajados)|servicios? desde/.test(s)) interrupciones = false
    if (interrupciones || /nacimiento|expedici|emision|extincion|remuneraciones percibidas|firma y sello|certifico que/.test(s)) {
      tabla = false
      inicio = undefined
      continue
    }
    const fechas = extraerFechas(s)
    if (/desde.*hasta|caracter de los servicios/.test(s) && !fechas.length) tabla = true
    if (fechas.length === 1 && /\bdesde\b/.test(s)) {
      inicio = { fecha: fechas[0], linea: i }
      continue
    }
    const separado = inicio && inicio.linea + 1 === i && /\bhasta\b/.test(s) && fechas.length === 1
    if (!separado && !(fechas.length === 2 && (tabla || /\b(desde|hasta|servicios?|periodo|ingreso|dependencia|comunes|docente)\b/.test(s)))) continue
    const candidato = { desde: separado ? inicio!.fecha : fechas[0], hasta: fechas.at(-1)!, page, lineas: separado ? [i - 1, i] : [i] }
    if (valido(candidato)) resultado.push(candidato)
    inicio = undefined
  }
  return resultado
}

/** Se actualiza solo la fila elegida. El certificado no decide aportes ni encuadre. */
export function resolverCertificado(filas: readonly Servicio[], r: Resolucion, idNuevo: number): Servicio[] {
  const previo = filas.find((f) => f.id === r.id)
  if (!valido(r.periodo) || (r.accion === 'agregar' ? !r.nuevo : !previo)) throw new Error('Revisá el tramo y el servicio elegido.')
  const { desde, hasta } = r.periodo
  const corregido = r.leido && !coinciden(r.leido, r.periodo)
  const origen: ProcedenciaServicio['origen'] = {
    fuente: 'certificado', documento: siguienteDocumento(filas),
    ...(r.pagina && { paginas: [r.pagina] }), ...(!r.leido && { transcrito: true }), ...(corregido && { corregido: true }),
  }
  const anterior = previo && procedencia(previo)
  const comparacion: z.infer<typeof cotejo> = {
    fecha: new Date().toISOString(), accion: r.accion, certificado: { desde, hasta, origen },
    ...(previo && anterior && { anterior: {
      desde: previo.desde, hasta: previo.hasta, origen: anterior.origen, editado: editado(previo),
    } }),
    ...(corregido && r.leido && { leido: { desde: r.leido.desde, hasta: r.leido.hasta } }),
  }
  if (r.accion === 'agregar' && r.nuevo) {
    const nuevo = { id: idNuevo, desde, hasta, tipo: r.nuevo.tipo, con_aportes: r.nuevo.con_aportes }
    return [...filas, { ...nuevo, procedencia: { version: 1, origen, inicial: datos(nuevo), cotejos: [comparacion] } }]
  }
  return filas.map((s) => {
    if (s.id !== r.id || !anterior) return s
    const fila = r.accion === 'usar' ? { ...s, desde, hasta } : s
    const fuente = r.accion === 'usar' ? { origen, inicial: datos(fila) } : anterior
    return { ...fila, procedencia: { ...fuente, version: 1, cotejos: [comparacion, ...anterior.cotejos].slice(0, 6) } }
  })
}
