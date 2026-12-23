import type { components } from '../../api/schema'
import { formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { importe, lapso } from '../../lib/valoresOficiales'

/**
 * Presentación de las diferencias entre constancias (contrato T-61, DESIGN.md §11.4). Solo da forma a lo que manda
 * la API: los nombres de cada dato, los valores y el signo de la diferencia que ya calculó el servidor. Nunca resta.
 */

const MONTO = /^-?\d+\.\d{2}$/
const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/
const FECHA = /^\d{4}-\d{2}-\d{2}$/
const DECIMAL = /^-?\d+(\.\d+)?$/

/** Los datos más comunes de las solicitudes y las respuestas, como los nombra el profesional. */
const NOMBRES: Record<string, string> = {
  advertencias: 'Advertencias',
  afiliado: 'Afiliado',
  aguinaldo: 'Aguinaldo',
  anios_computados: 'Años computados',
  anios_continuos_regimen: 'Años seguidos en el régimen',
  anios_escuelas_desfavorables: 'Años en escuelas muy desfavorables o de educación especial',
  anios_servicios_regimen: 'Años de servicios en el régimen',
  adicional_titulo: 'Adicional de la sentencia',
  aplicado: 'Aplicado',
  aporte_inssjp: 'Aporte al INSSJP',
  beneficiarios: 'Beneficiarios',
  bono_previsional: 'Bono previsional',
  caja: 'Caja',
  caja_nombre: 'Nombre de la caja',
  cajas: 'Cajas',
  capital: 'Capital',
  causante: 'Causante',
  coeficiente_interes: 'Coeficiente de interés',
  cobrado: 'Haberes cobrados',
  componentes: 'Componentes',
  condicion_aportante: 'Condición del aportante',
  con_aportes: 'Con aportes',
  criterio: 'Criterio',
  criterio_actualizacion: 'Criterio de actualización',
  cumple: 'Cumple',
  deduccion: 'Deducción del art. 9 ap. 2',
  descuento_subsidios: 'Descuento de subsidios',
  descuento_suplemento: 'Descuento del suplemento',
  desde: 'Desde',
  diferencia: 'Diferencia',
  fallo_abarca_subsidios: 'El fallo abarca los subsidios',
  fecha_cese: 'Cese',
  fecha_diagnostico: 'Diagnóstico',
  fecha_fallecimiento: 'Fallecimiento',
  fecha_invalidez: 'Invalidez',
  fecha_liquidacion: 'Fecha de la liquidación',
  fecha_nacimiento: 'Nacimiento',
  fecha_reclamo: 'Reclamo administrativo',
  fecha_solicitud: 'Solicitud',
  formula: 'Fórmula',
  fuente: 'Fuente',
  haber: 'Haber',
  haber_base: 'Haber base',
  haber_cobrado: 'Haber cobrado',
  haber_final: 'Haber final',
  haber_general: 'Haber general',
  haber_general_inicial: 'Haber general del alta',
  haber_inicial: 'Haber inicial',
  haber_inicial_judicial: 'Haber inicial de la sentencia',
  haber_judicial: 'Haber de la sentencia',
  haber_maximo: 'Haber máximo',
  haber_minimo: 'Haber mínimo',
  haber_reajustado: 'Haber reajustado',
  haber_regimen: 'Haber del régimen',
  haber_regimen_inicial: 'Haber del régimen en el alta',
  haber_sin_topes: 'Haber sin topes',
  hijos: 'Hijos',
  hasta: 'Hasta',
  limite: 'Límite',
  maxima: 'Mayor quita',
  meses_con_quita: 'Meses con quita',
  meses_sobre_umbral: 'Meses que llegan al 15 %',
  importes: 'Importes',
  incluir_aguinaldo: 'Incluir aguinaldo',
  ingreso_base: 'Ingreso base',
  interes: 'Interés',
  intereses: 'Intereses',
  meses_computados: 'Meses computados',
  minimo_garantizado: 'Haber mínimo garantizado',
  modo_promedio: 'Cómo se arma el promedio',
  moneda: 'Moneda',
  monto: 'Monto',
  moratoria: 'Por moratoria',
  movilidad: 'Movilidad',
  norma: 'Norma',
  otras_prestaciones: 'Otras prestaciones',
  pagos_a_cuenta: 'Pagos a cuenta',
  pagos_reconocidos: 'Pagos reconocidos',
  pap: 'PAP',
  pbu: 'PBU',
  pc: 'PC',
  perdida: 'Pérdida',
  periodo: 'Período',
  periodo_alta: 'Alta',
  periodo_base: 'Período base',
  periodo_desde: 'Desde',
  periodo_final: 'Período final',
  periodo_hasta: 'Hasta',
  piso_legal: 'Piso legal',
  porcentaje_incapacidad: 'Porcentaje de incapacidad',
  prescripcion: 'Prescripción',
  prescripto: 'Prescripto',
  prestacion: 'Prestación',
  promedio_actualizado: 'Promedio actualizado',
  promedio_autonomo: 'Promedio de autónomo',
  promedio_remuneraciones: 'Promedio de las remuneraciones',
  quita_maxima: 'Quita máxima',
  quita_tope: 'Quita del tope',
  regimen: 'Régimen',
  regimen_moratoria: 'Régimen de la moratoria',
  regimen_diferencial: 'Régimen diferencial',
  regimen_especial: 'Régimen especial',
  regimenes: 'Regímenes',
  reciprocidad: 'Reciprocidad entre cajas',
  remuneracion_cargo: 'Remuneración del cargo',
  remuneraciones: 'Remuneraciones',
  remuneraciones_cargo: 'Remuneración del cargo',
  requisitos: 'Requisitos',
  servicios: 'Servicios',
  sexo: 'Sexo',
  subsidios: 'Subsidios',
  suplemento: 'Suplemento',
  suplemento_smvm: 'Suplemento del 82 % del SMVM',
  supera_umbral: 'Supera el umbral',
  tasa: 'Tasa de interés',
  tipo: 'Tipo',
  tope: 'Tope',
  tope_aplicado: 'Tope aplicado',
  tope_declarado_inconstitucional: 'Tope declarado inconstitucional',
  tope_haber_maximo: 'Haber máximo',
  total: 'Total',
  total_mensual: 'Total del mes',
  total_pensiones: 'Total de las pensiones',
  totales: 'Totales',
  tramos_sentencia: 'Tramos de la sentencia',
  treinta_anios_efectivos: '30 años de aportes efectivos',
  ultima: 'Último mes',
  ultimo_cese_en_regimen: 'Último cese en el régimen',
  variacion_acumulada: 'Variación acumulada',
  version_datos: 'Versión de datos',
  zona_austral: 'Zona austral',
}

/** Datos en puntos porcentuales: con dos decimales parecen montos, pero no lo son. */
const PORCENTAJES = new Set(['movilidad', 'variacion_acumulada', 'porcentaje', 'porcentaje_aplicado', 'porcentaje_incapacidad', 'porcentaje_legal_total', 'quita_maxima'])

/** El nombre de un dato de la API si está en la lista; para textos donde no conviene inventar uno. */
export const nombreConocido = (clave: string): string | undefined => NOMBRES[clave]

function nombreDe(clave: string) {
  if (NOMBRES[clave]) return NOMBRES[clave]
  const texto = clave.replaceAll('_', ' ').replace(/\banios\b/g, 'años')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

type Segmento = { clave: string } | { indice: string }

function segmentos(ruta: string): Segmento[] {
  return [...ruta.matchAll(/([^.[\]]+)|\[([^\]]*)\]/g)].map((m): Segmento => (m[1] !== undefined ? { clave: m[1] } : { indice: m[2] ?? '' }))
}

/** La última clave de la ruta, para saber de qué dato se trata (`tramos_sentencia[0].hasta` → `hasta`). */
export function claveDe(ruta: string) {
  const claves = segmentos(ruta).flatMap((s) => ('clave' in s ? [s.clave] : []))
  return claves.at(-1) ?? ''
}

/** `tramos_sentencia[0].hasta` → «Tramos de la sentencia › 1.º › Hasta»; `cobrado[2024-03].monto` → «… › 03/2024 › Monto». */
export function nombreDeRuta(ruta: string) {
  const partes = segmentos(ruta).flatMap((s) => {
    if ('clave' in s) return [nombreDe(s.clave)]
    if (s.indice === '') return []
    if (/^\d+$/.test(s.indice)) return [`${Number(s.indice) + 1}.º`]
    return [PERIODO.test(s.indice) ? formatPeriodo(s.indice) : s.indice]
  })
  return partes.join(' › ') || ruta
}

function esPorcentaje(clave: string) {
  return PORCENTAJES.has(clave) || clave.startsWith('porcentaje')
}

/** Un valor de la solicitud o de la respuesta, como texto para leer. `clave` dice qué dato es. */
export function formatValor(valor: unknown, clave = ''): string {
  if (valor === null || valor === undefined) return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (typeof valor === 'number') return formatDecimal(String(valor))
  if (Array.isArray(valor)) return valor.length === 0 ? 'Ninguno' : JSON.stringify(valor)
  if (typeof valor === 'object') return Object.keys(valor).length === 0 ? '—' : JSON.stringify(valor)
  const texto = String(valor)
  if (esPorcentaje(clave) && DECIMAL.test(texto)) return `${formatDecimal(texto)} %`
  if (MONTO.test(texto)) return formatPesos(texto)
  if (PERIODO.test(texto)) return formatPeriodo(texto)
  if (FECHA.test(texto)) return formatIsoDate(texto)
  if (DECIMAL.test(texto) && texto.includes('.')) return formatDecimal(texto)
  return texto
}

function conSigno(diferencia: string) {
  const negativa = diferencia.startsWith('-')
  const absoluta = negativa ? diferencia.slice(1) : diferencia
  const signo = /^0+(\.0+)?$/.test(absoluta) ? '' : negativa ? '− ' : '+ '
  return { signo, absoluta }
}

/**
 * La diferencia que informó la API, con el signo escrito: «+ $ 500,00», «− $ 15.431,40», «+ 0,0007», «+ 0,25 p. p.».
 * No se calcula: se quita el signo del texto y se vuelve a escribir delante.
 */
export function formatDiferencia(diferencia: string, clave = ''): string {
  const { signo, absoluta } = conSigno(diferencia)
  if (esPorcentaje(clave)) return `${signo}${formatDecimal(absoluta)} p. p.`
  if (MONTO.test(absoluta)) return `${signo}${formatPesos(absoluta)}`
  return `${signo}${formatDecimal(absoluta)}`
}

/** El `valor` de un paso de la trazabilidad según su `unidad`, como lo muestra la comparación de criterios. */
export function formatValorDePaso(valor: string, unidad: string) {
  if (unidad === 'pesos') return formatPesos(valor)
  if (unidad === 'porcentaje') return `${formatDecimal(valor)} %`
  if (unidad === 'anios') return `${formatDecimal(valor)} años`
  if (unidad === 'coeficiente') return formatDecimal(valor)
  return valor
}

/** La diferencia del `valor` de un paso, con la unidad del paso. */
export function formatDiferenciaDePaso(diferencia: string, unidad: string) {
  const { signo, absoluta } = conSigno(diferencia)
  if (unidad === 'pesos') return `${signo}${formatPesos(absoluta)}`
  if (unidad === 'porcentaje') return `${signo}${formatDecimal(absoluta)} p. p.`
  if (unidad === 'anios') return `${signo}${formatDecimal(absoluta)} años`
  return `${signo}${formatDecimal(absoluta)}`
}

export const tipoDeCambio = {
  agregado: 'Nuevo',
  quitado: 'Ya no está',
  cambiado: 'Cambia',
} as const

export const cambioDeTabla = {
  agregada: 'Tabla nueva',
  quitada: 'Ya no se usa',
  modificada: 'Otra versión',
} as const

type PasoConValores = components['schemas']['Paso'] | null
const VALORES_NOMBRADOS = 4

/**
 * Qué valores oficiales cambian entre las dos versiones de un paso (B-12). Una constancia sellada antes de que se
 * informaran no los tiene: eso no es un cambio del cálculo, y se dice así.
 */
export function cambiosDeValores(antes: PasoConValores, despues: PasoConValores, rotulos: { a: string; b: string }) {
  const [a, b] = [antes, despues].map((paso) => new Map((paso?.insumos ?? []).flatMap((insumo) =>
    insumo.valores.map((v): [string, string] => [`${insumo.concepto} de ${lapso(v)}`, importe(v.valor, insumo.unidad)]))))
  if (a.size === 0) return `«${rotulos.a}» no informa los valores oficiales que usó: es de una versión anterior.`
  if (b.size === 0) return `«${rotulos.b}» no informa los valores oficiales que usó: es de una versión anterior.`
  const lista = (nombres: string[]) => nombres.slice(0, VALORES_NOMBRADOS).join('; ')
    + (nombres.length > VALORES_NOMBRADOS ? `; y ${nombres.length - VALORES_NOMBRADOS} más` : '')
  const cambian = [...a].filter(([clave, valor]) => b.has(clave) && b.get(clave) !== valor).map(([clave, valor]) => `${clave}: ${valor} → ${b.get(clave)}`)
  const partes: [string, string[]][] = [
    ['Valores oficiales que cambian', cambian],
    [`Solo en «${rotulos.a}»`, [...a.keys()].filter((clave) => !b.has(clave))],
    [`Solo en «${rotulos.b}»`, [...b.keys()].filter((clave) => !a.has(clave))],
  ]
  return partes.filter(([, nombres]) => nombres.length > 0).map(([titulo, nombres]) => `${titulo}: ${lista(nombres)}.`).join(' ')
    || 'Cambia la norma o la fuente de los valores oficiales.'
}
