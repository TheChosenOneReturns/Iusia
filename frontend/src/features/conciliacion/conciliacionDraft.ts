import type { components } from '../../api/schema'
import type { LedgerText } from '../../components/ui/MonthlyLedger'
import { firmaEstable } from '../../lib/casos/contenido'
import { claveDePlanilla, importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'

type Schemas = components['schemas']
export type Caso = Schemas['HaberInicialSolicitud']
export type ConciliacionSolicitud = Schemas['ConciliacionSolicitud']
export type ConciliacionResultado = Schemas['ConciliacionResultado']
export type MesConciliado = Schemas['MesConciliado']
export type Causa = Schemas['CausaDeDiferencia']
type DetalleBeneficio = Schemas['DetalleBeneficio']
type MesDelBeneficio = Schemas['MesDelBeneficio']
type Tipo = NonNullable<MesDelBeneficio['tipo']>

/** Los datos sueltos del documento, en el orden en que se muestran. */
export const camposDelDetalle = {
  haber_inicial: 'Haber inicial',
  pbu: 'PBU',
  pc: 'PC',
  pap: 'PAP',
  promedio_dependencia: 'Promedio de remuneraciones',
  promedio_autonomo: 'Promedio de rentas de autónomo',
  anios_pc: 'Años de la PC',
  anios_pap: 'Años de la PAP',
  periodo_alta: 'Mes de alta',
  fecha_cese: 'Fecha de cese',
} as const
export type CampoDelDetalle = keyof typeof camposDelDetalle
export const esDeAnios = (campo: CampoDelDetalle) => campo === 'anios_pc' || campo === 'anios_pap'
export const esImporte = (campo: CampoDelDetalle) => !esDeAnios(campo) && campo !== 'periodo_alta' && campo !== 'fecha_cese'

/**
 * De dónde salió un dato (docs/plan-maestro/02-documentos.md). Va en el borrador del caso, no en la solicitud: solo la
 * página, nunca el archivo ni su nombre. Sin procedencia, se cargó a mano.
 */
export interface Procedencia {
  fuente: 'documento' | 'planilla'
  pagina?: number
  /** Se corrigió después de leerlo: el documento ya no lo acredita. */
  corregido?: boolean
}

export interface FilaDelDetalle {
  id: number
  periodo: string
  tipo: string
  /** La remuneración o la renta, como en los demás libros mensuales. */
  monto: string
  coeficiente: string
  actualizada: string
  procedencia?: Procedencia
}

export interface DetalleBorrador {
  datos: Record<CampoDelDetalle, string>
  procedencias: Partial<Record<CampoDelDetalle, Procedencia>>
  meses: FilaDelDetalle[]
}

const sinDatos = Object.fromEntries(Object.keys(camposDelDetalle).map((campo) => [campo, ''])) as Record<CampoDelDetalle, string>
export const detalleVacio: DetalleBorrador = { datos: sinDatos, procedencias: {}, meses: [] }

/** Un borrador de otra versión puede no traer algún dato. */
export const completar = (borrador?: Partial<DetalleBorrador>): DetalleBorrador => ({
  datos: { ...sinDatos, ...borrador?.datos }, procedencias: borrador?.procedencias ?? {}, meses: borrador?.meses ?? [],
})

export const siguienteId = (filas: readonly { id: number }[]) => Math.max(0, ...filas.map(({ id }) => id)) + 1

/** Cambiar un dato leído lo deja como corregido a mano. */
export function editarDato(borrador: DetalleBorrador, campo: CampoDelDetalle, valor: string): DetalleBorrador {
  const previa = borrador.procedencias[campo]
  const procedencias = { ...borrador.procedencias }
  if (!valor.trim()) delete procedencias[campo]
  else if (previa) procedencias[campo] = { ...previa, corregido: true }
  return { ...borrador, datos: { ...borrador.datos, [campo]: valor }, procedencias }
}

export function editarMes(borrador: DetalleBorrador, id: number, cambio: Partial<FilaDelDetalle>): DetalleBorrador {
  return {
    ...borrador,
    meses: borrador.meses.map((fila) => (fila.id === id
      ? { ...fila, ...cambio, ...(fila.procedencia ? { procedencia: { ...fila.procedencia, corregido: true } } : {}) }
      : fila)),
  }
}

export function textoDeProcedencia(procedencia?: Procedencia) {
  if (!procedencia) return 'Cargado a mano'
  const fuente = procedencia.fuente === 'planilla' ? 'Planilla' : `Documento${procedencia.pagina ? `, pág. ${procedencia.pagina}` : ''}`
  return procedencia.corregido ? `${fuente} · corregido a mano` : fuente
}

// --- Validación ---------------------------------------------------------------------------------

const IMPORTE = 'Ingresá un importe de cero o más, por ejemplo 1.253.182,22.'

/** «1.253.182,22» → «1253182.22». `undefined` si no es un importe de cero o más. */
export function importeNoNegativo(texto: string) {
  const partes = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(importeDePlanilla(texto))
  return partes ? `${partes[1]}.${(partes[2] ?? '').padEnd(2, '0')}` : undefined
}

/** «1,405108» → «1.405108». */
export function coeficienteDe(texto: string) {
  const partes = /^(\d+)(?:[.,](\d+))?$/.exec(texto.trim())
  return partes ? partes[1] + (partes[2] ? '.' + partes[2] : '') : undefined
}

const esTipo = (tipo: string): tipo is Tipo => tipo === 'dependencia' || tipo === 'autonomo'
export const tiposDelMes: Record<Tipo, string> = { dependencia: 'Relación de dependencia', autonomo: 'Autónomo' }

/** El detalle del beneficio como lo pide la API, o los errores por campo (`meses.3.monto`). */
export function leerBorrador({ datos, meses }: DetalleBorrador): { detalle?: DetalleBeneficio; errores: Record<string, string> } {
  const errores: Record<string, string> = {}
  const detalle: DetalleBeneficio = {}
  for (const campo of Object.keys(camposDelDetalle) as CampoDelDetalle[]) {
    const texto = datos[campo].trim()
    if (!texto) continue
    if (campo === 'anios_pc' || campo === 'anios_pap') {
      if (/^\d{1,2}$/.test(texto) && Number(texto) <= 70) detalle[campo] = Number(texto)
      else errores[campo] = 'Ingresá años completos, de 0 a 70.'
    } else if (campo === 'periodo_alta' || campo === 'fecha_cese') {
      detalle[campo] = texto
    } else {
      const importe = importeNoNegativo(texto)
      if (importe) detalle[campo] = importe
      else errores[campo] = IMPORTE
    }
  }
  const filas = meses.map((fila, i): MesDelBeneficio => {
    const remuneracion = fila.monto.trim() ? importeNoNegativo(fila.monto) : undefined
    const actualizada = fila.actualizada.trim() ? importeNoNegativo(fila.actualizada) : undefined
    const coeficiente = fila.coeficiente.trim() ? coeficienteDe(fila.coeficiente) : undefined
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(fila.periodo)) errores[`meses.${i}.periodo`] = 'Ingresá el mes.'
    if (!esTipo(fila.tipo)) errores[`meses.${i}.tipo`] = 'Elegí el tipo.'
    if (fila.monto.trim() ? !remuneracion : !fila.actualizada.trim()) {
      errores[`meses.${i}.monto`] = fila.monto.trim() ? IMPORTE : 'Falta la remuneración o la actualizada.'
    }
    if (fila.actualizada.trim() && !actualizada) errores[`meses.${i}.actualizada`] = IMPORTE
    if (fila.coeficiente.trim() && !coeficiente) errores[`meses.${i}.coeficiente`] = 'Ingresá el coeficiente, por ejemplo 1,405108.'
    return {
      periodo: fila.periodo,
      ...(fila.tipo === 'autonomo' ? { tipo: 'autonomo' } : {}),
      ...(remuneracion ? { remuneracion } : {}),
      ...(coeficiente ? { coeficiente } : {}),
      ...(actualizada ? { actualizada } : {}),
    }
  })
  if (Object.keys(errores).length) return { errores }
  if (filas.length) detalle.meses = filas
  if (!Object.keys(detalle).length) return { errores: { detalle: 'Cargá al menos un dato del documento para comparar.' } }
  return { detalle, errores }
}

/**
 * El caso que se compara: el de la carga con los coeficientes oficiales, que son los que usa ANSES. Con el criterio
 * judicial, la diferencia sería el reclamo y no un error de la cuenta.
 */
export function casoParaComparar(caso: Caso): Caso {
  const resto: Caso = { ...caso, criterio_actualizacion: 'oficial' }
  delete resto.detalle_promedio
  return resto
}

/** Las filas de una planilla: período y remuneración, y opcionales el coeficiente, la actualizada y el tipo. */
export function filasDePlanilla(texto: string, desde: number): FilaDelDetalle[] {
  return readCsvRows(texto, ['periodo', 'remuneracion'], ['coeficiente', 'actualizada', 'tipo']).map((fila, i) => ({
    id: desde + i,
    periodo: periodoDePlanilla(fila.periodo),
    monto: importeDePlanilla(fila.remuneracion),
    coeficiente: fila.coeficiente ?? '',
    actualizada: importeDePlanilla(fila.actualizada ?? ''),
    tipo: fila.tipo ? claveDePlanilla(fila.tipo) : 'dependencia',
    procedencia: { fuente: 'planilla' },
  }))
}

// --- Vigencia -----------------------------------------------------------------------------------

/** Un resumen corto del contenido: el orden de las claves no lo cambia. */
function huella(valor: unknown): string {
  const texto = firmaEstable(valor)
  let suma = 5381
  for (let i = 0; i < texto.length; i++) suma = (suma * 33 + texto.charCodeAt(i)) >>> 0
  return `${texto.length.toString(36)}-${suma.toString(36)}`
}

/**
 * Con qué se comparó. Se guardan las huellas y no la solicitud: repetiría todas las remuneraciones en el borrador del
 * caso, que admite hasta 512 KiB.
 */
export interface BaseComparada {
  caso: string
  documento: string
}
export const baseDe = ({ haber_inicial: caso, detalle_beneficio: documento }: ConciliacionSolicitud): BaseComparada =>
  ({ caso: huella(caso), documento: huella(documento) })

/** Qué cambió desde que se comparó. `undefined` si la comparación sigue siendo de lo que está cargado. */
export function cambioDesde(comparada: BaseComparada, caso: Caso | undefined, borrador: DetalleBorrador) {
  const delCaso = !caso || comparada.caso !== huella(casoParaComparar(caso))
  const delDocumento = comparada.documento !== huella(leerBorrador(borrador).detalle)
  if (!delCaso && !delDocumento) return undefined
  return delCaso && delDocumento ? 'Cambiaron la carga del caso y los datos del documento.'
    : delCaso ? 'Cambió la carga del caso.' : 'Cambiaron los datos del documento.'
}

/** Cómo decide el profesional que queda la base (B31): se guarda con la comparación de la que habla. */
export interface Decision {
  estado: 'conciliada' | 'pendiente' | 'excepcion'
  motivo: string
  base: BaseComparada
}
export const mismaBase = (a: BaseComparada | undefined, b: BaseComparada) => a?.caso === b.caso && a.documento === b.documento
export const estadosDeLaBase: Record<Decision['estado'], { nombre: string; ayuda: string }> = {
  conciliada: { nombre: 'Conciliada', ayuda: 'Las dos cuentas quedaron revisadas y esta es la base del caso.' },
  pendiente: { nombre: 'Diferencia pendiente', ayuda: 'Falta un dato o una respuesta para saber de dónde sale la diferencia.' },
  excepcion: { nombre: 'Excepción justificada', ayuda: 'La diferencia se conoce y se acepta por un motivo que queda escrito.' },
}
/** Aceptar una diferencia sin decir por qué no le sirve a quien retome el caso. */
export const pideMotivo = (estado: Decision['estado'], resultado: ConciliacionResultado) =>
  estado === 'excepcion' || (estado === 'conciliada' && resultado.estado === 'difiere')

// --- Vista de los meses -------------------------------------------------------------------------

/** Las causas, juntas por lo que hay que revisar. */
export const gruposDeCausas: { id: string; nombre: string; causas: readonly Causa[] }[] = [
  { id: 'faltan', nombre: 'Faltantes', causas: ['falta_en_el_documento', 'fuera_del_promedio', 'falta_en_la_carga'] },
  { id: 'repetidos', nombre: 'Repetidos', causas: ['fila_repetida'] },
  { id: 'sac', nombre: 'SAC', causas: ['sac'] },
  { id: 'topes', nombre: 'Topes', causas: ['tope_mensual', 'tope_al_cese', 'servicios_simultaneos'] },
  { id: 'importes', nombre: 'Importes', causas: ['remuneracion', 'sin_identificar'] },
  { id: 'indice', nombre: 'Índice', causas: ['coeficiente'] },
]

export const grupoDe = (causa: Causa) => gruposDeCausas.find(({ causas }) => causas.includes(causa))?.id

/** Una etiqueta corta de la causa de un mes; la frase completa viene de la API. */
export const etiquetaDeCausa: Partial<Record<Causa, string>> = {
  falta_en_el_documento: 'No está en el documento',
  fuera_del_promedio: 'Fuera del promedio de Iusia',
  falta_en_la_carga: 'Falta en el caso',
  fila_repetida: 'Repetido',
  sac: 'SAC',
  tope_mensual: 'Tope del mes',
  tope_al_cese: 'Tope al cese',
  servicios_simultaneos: 'Tope a la suma',
  remuneracion: 'Importe distinto',
  coeficiente: 'Coeficiente distinto',
  sin_identificar: 'Sin identificar',
}

export const textosDelLibro: LedgerText = {
  group: 'Mes del documento',
  period: 'Mes',
  amount: 'Remuneración',
  type: 'Tipo',
  remove: 'Quitar el mes',
  count: (n) => (n === 1 ? '1 mes cargado' : `${n} meses cargados`),
  rest: (n) => `Mostrar los ${n} meses restantes`,
  first: 'Mostrar solo los primeros 12',
  clear: 'Quitar todos',
  confirm: (n) => `¿Quitar los ${n}?`,
}
