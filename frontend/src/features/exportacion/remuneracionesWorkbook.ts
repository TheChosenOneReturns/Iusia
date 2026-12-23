import type { CellObject, Row } from 'write-excel-file/browser'
import type { components } from '../../api/schema'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { formatEnMoneda, formatOriginales } from '../../lib/monedas'
import { aniosCumplidos } from '../haber-inicial/caseSummaryData'
import { criteriaSheets, stepValuesSheets } from './reportData'
import { workbookSheet } from './writeWorkbook'
import { ALTO_LOGO, ANCHO_LOGO, logoIusiaPng } from './logoIusia'

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
type Detalle = components['schemas']['DetallePromedio']
type Mes = components['schemas']['MesDelPromedio']
type Moratoria = components['schemas']['MoratoriaResultado']

export type VistaRemuneraciones = 'efectivas' | 'ultimos_10_anios' | 'completo_baches'

/** Lo que hace falta para la planilla: el resultado con su detalle y, si están, la solicitud, el nombre y el análisis. */
export interface DatosDelDetalle {
  result: Result & { detalle_promedio: Detalle }
  request?: Request
  nombre?: string
  criterio?: string
  vista?: VistaRemuneraciones
  moratoria?: Moratoria
}

// La paleta de Iusia en la planilla: el morado de la marca, su tinta y los lilas de las filas.
const MORADO = '#6B2FD6'
const TINTA = '#2a1a5e'
const GRIS = '#6b6488'
const LILA_FILA = '#F7F4FF'
const LILA_LINEA = '#E6DEFA'
const LILA_FUERTE = '#EDE6FF'
const AMBAR = '#FFF1CC'
const AMBAR_TEXTO = '#7a5200'

const PESOS = '"$" #,##0.00'
/** Un importe que llegó en una moneda anterior no se redondea al pasarlo a pesos: $a 27.000 son $ 0,0027. */
const PESOS_EXACTOS = '"$" #,##0.00##########'
const COLUMNAS = 9
const ANCHOS = [12, 18, 15, 18, 18, 10, 18, 16, 20]
const ENCABEZADOS = [
  'Período', 'Remuneración declarada', 'SAC informado', 'Remuneración computable', 'Base imponible máxima',
  '¿Topeada?', 'Remuneración tomada', 'Coeficiente al cese', 'Remuneración actualizada',
]
/** Las dos columnas de más cuando algún mes tiene renta de autónomo (T-154). Van antes de la actualizada, que es la última. */
const COLUMNAS_RENTA = [{ titulo: 'Renta de autónomo', ancho: 18 }, { titulo: 'Excedente descontado', ancho: 18 }]

const antesDeLaUltima = <T,>(lista: T[], nuevos: T[]) => [...lista.slice(0, -1), ...nuevos, ...lista.slice(-1)]

/** La forma de la tabla según el detalle: nueve columnas, u once si hay rentas de autónomo. */
function tablaDe(detalle: Detalle) {
  const conRenta = detalle.meses.some((mes) => mes.renta_autonoma !== undefined)
  return {
    conRenta,
    columnas: conRenta ? COLUMNAS + COLUMNAS_RENTA.length : COLUMNAS,
    anchos: conRenta ? antesDeLaUltima(ANCHOS, COLUMNAS_RENTA.map(({ ancho }) => ancho)) : ANCHOS,
    encabezados: conRenta ? antesDeLaUltima(ENCABEZADOS, COLUMNAS_RENTA.map(({ titulo }) => titulo)) : ENCABEZADOS,
  }
}

/** La fila del encabezado de la tabla: todo lo de arriba queda fijo al bajar. */
const FILA_ENCABEZADO = 9

const vacia = (): CellObject => ({ value: '' })
const pesos = (monto: string | undefined, extra: CellObject = {}): CellObject =>
  monto === undefined ? { ...vacia(), ...extra } : { value: Number(monto), type: Number, format: PESOS, ...extra }

/** Una fila que ocupa todo el ancho, para títulos y notas. */
function filaEntera(celda: CellObject, columnas = COLUMNAS): Row {
  return [{ ...celda, columnSpan: columnas }, ...Array.from({ length: columnas - 1 }, () => null)]
}

function dato(etiqueta: string, valor: CellObject): Row {
  return [
    { value: etiqueta, textColor: GRIS, fontSize: 10, alignVertical: 'center' },
    { columnSpan: 3, textColor: TINTA, fontWeight: 'bold', alignVertical: 'center', ...valor }, null, null,
  ]
}

function filaDeMes(mes: Mes, par: boolean, conRenta: boolean, motivoVacio = 'Sin remuneración en relación de dependencia: no entra en el promedio'): Row {
  const columnas = conRenta ? COLUMNAS + COLUMNAS_RENTA.length : COLUMNAS
  const fondo: CellObject = {
    ...(par ? { backgroundColor: LILA_FILA } : {}),
    bottomBorderColor: LILA_LINEA,
    bottomBorderStyle: 'thin',
    alignVertical: 'center',
  }
  const periodo: CellObject = { ...fondo, value: formatPeriodo(mes.periodo), fontWeight: 'bold', textColor: mes.computa ? TINTA : GRIS }
  if (!mes.computa) {
    return [
      periodo,
      {
        ...fondo, columnSpan: columnas - 1, fontStyle: 'italic', textColor: GRIS,
        value: motivoVacio,
      },
      ...Array.from({ length: columnas - 2 }, () => null),
    ]
  }
  // Dos topes distintos: el de cada mes, antes de actualizar, y el del cese, sobre lo ya actualizado (T-151).
  const alCese = mes.actualizada_sin_tope !== undefined
  const tope = mes.topeada && alCese ? 'Mes y cese' : mes.topeada ? 'Sí' : alCese ? 'Al cese' : undefined
  // Con una moneda anterior (T-239), lo declarado va como se cargó, y lo que se toma, en pesos y sin redondear.
  const enSuMoneda = (texto: string): CellObject => ({ ...fondo, value: texto, align: 'right' })
  const exacta = mes.tomada_exacta === undefined ? undefined : { ...pesos(mes.tomada_exacta, fondo), format: PESOS_EXACTOS }
  const conSac = mes.originales?.filter(({ sac }) => sac)
  return [
    periodo,
    mes.originales ? enSuMoneda(formatOriginales(mes.originales)) : pesos(mes.remuneracion, fondo),
    conSac?.length ? enSuMoneda(conSac.map(({ sac, moneda }) => formatEnMoneda(sac!, moneda)).join(' + ')) : pesos(mes.sac, fondo),
    exacta ?? pesos(mes.computable, fondo),
    mes.tope === undefined
      ? { ...fondo, value: 'Sin tope', fontStyle: 'italic', textColor: GRIS, align: 'right' }
      : pesos(mes.tope, fondo),
    tope
      ? { ...fondo, value: tope, align: 'center', fontWeight: 'bold', backgroundColor: AMBAR, textColor: AMBAR_TEXTO }
      : { ...fondo, value: 'No', align: 'center', textColor: GRIS },
    exacta ?? pesos(mes.tomada, fondo),
    // El coeficiente llega con 12 decimales: la celda los guarda todos y muestra 6.
    { ...fondo, value: Number(mes.coeficiente), type: Number, format: '0.000000' },
    ...(conRenta ? [pesos(mes.renta_autonoma, fondo), pesos(mes.excedente_descontado, fondo)] : []),
    pesos(mes.actualizada, { ...fondo, fontWeight: 'bold', textColor: TINTA }),
  ]
}

function total(etiqueta: string, valor: CellObject, columnas: number, destacado = false): Row {
  const estilo: CellObject = destacado
    ? { backgroundColor: LILA_FUERTE, fontWeight: 'bold', textColor: MORADO, fontSize: 12 }
    : { fontWeight: 'bold', textColor: TINTA }
  return [
    { ...estilo, value: etiqueta, columnSpan: columnas - 1, align: 'right', alignVertical: 'center', height: destacado ? 24 : 20 },
    ...Array.from({ length: columnas - 2 }, () => null),
    { ...estilo, alignVertical: 'center', ...valor },
  ]
}

const sexos = { mujer: 'Mujer', varon: 'Varón' } as const

export function sumarMeses(periodo: string, delta: number): string {
  const anio = Number(periodo.slice(0, 4))
  const mes = Number(periodo.slice(5, 7)) - 1 + delta
  const anioDestino = anio + Math.floor(mes / 12)
  const mesDestino = ((mes % 12) + 12) % 12 + 1
  return `${anioDestino}-${String(mesDestino).padStart(2, '0')}`
}

export function mesesEntre(desde: string, hasta: string): string[] {
  if (desde > hasta) return []
  const salida: string[] = []
  let actual = desde
  while (actual <= hasta) {
    salida.push(actual)
    actual = sumarMeses(actual, 1)
  }
  return salida
}

export function mesDeLos18(fechaNacimiento: string): string {
  const [anio, mes, dia] = fechaNacimiento.split('-').map(Number)
  if (mes === 2 && dia === 29) return `${anio + 18}-03`
  const base = `${anio + 18}-${String(mes).padStart(2, '0')}`
  return dia === 1 ? base : sumarMeses(base, 1)
}

function ventanaMoratoriaPeriodo(periodo: string, fechaNacimiento?: string): string {
  if (fechaNacimiento && periodo < mesDeLos18(fechaNacimiento)) return 'Anterior a los 18 años'
  if (periodo <= '1993-09') return 'Ley 24.476 (hasta 09/1993)'
  if (periodo <= '2008-12') return 'Ley 27.705 · Unidad de Pago (hasta 12/2008) / UCAP (hasta 03/2012)'
  if (periodo <= '2012-03') return 'Ley 27.705 · UCAP (hasta 03/2012)'
  return 'Sin moratoria vigente (posterior a 03/2012)'
}

function ventanaMoratoriaTramo(desde: string, hasta: string, fechaNacimiento?: string): string {
  const partes: string[] = []
  const inicio18 = fechaNacimiento ? mesDeLos18(fechaNacimiento) : undefined
  if (inicio18 && desde < inicio18) partes.push('Anterior a los 18 años')
  const desdeMayor = inicio18 && desde < inicio18 ? inicio18 : desde
  if (desdeMayor <= hasta) {
    if (desdeMayor <= '1993-09') partes.push('Ley 24.476 (hasta 09/1993)')
    if (desdeMayor <= '2008-12' && hasta >= '1993-10') {
      partes.push('Ley 27.705 · Unidad de Pago (hasta 12/2008)')
    }
    if (desdeMayor <= '2012-03' && hasta >= '2009-01') {
      partes.push('Ley 27.705 · UCAP (hasta 03/2012)')
    }
    if (hasta > '2012-03') partes.push('Posterior a 03/2012 (sin moratoria vigente)')
  }
  return partes.join(' · ') || ventanaMoratoriaPeriodo(desde, fechaNacimiento)
}

export function estadoMesVacio(periodo: string, request?: Request): string {
  if (!request) return 'Sin remuneración en relación de dependencia: no entra en el promedio'
  const cubren = request.servicios.filter((sv) => sv.desde.slice(0, 7) <= periodo && periodo <= sv.hasta.slice(0, 7))
  if (cubren.some((sv) => sv.con_aportes && sv.moratoria)) {
    return 'Regularizado por moratoria: sin remuneración en relación de dependencia'
  }
  if (cubren.some((sv) => sv.con_aportes && sv.tipo === 'autonomo')) {
    return 'Aporte autónomo o monotributo en el período'
  }
  if (cubren.some((sv) => sv.con_aportes && sv.tipo === 'dependencia')) {
    return 'Servicio en relación de dependencia declarado sin remuneración cargada'
  }
  if (cubren.length > 0) {
    return 'Servicio declarado sin aportes ni remuneración cargada'
  }
  return `Sin servicio ni remuneración registrada (bache) · ${ventanaMoratoriaPeriodo(periodo, request.afiliado.fecha_nacimiento)}`
}

export interface ResumenAnio {
  anio: number
  dependencia: number
  autonomo: number
  moratoria: number
  remuneraciones: number
  baches: number
  diagnostico: string
}

export interface TramoFaltante {
  desde: string
  hasta: string
  meses: number
  tipo: 'Sin servicios (bache)' | 'Dependencia sin remuneración cargada'
  posibleMoratoria: string
}

export function analizarBaches(request: Request): { desde: string; hasta: string; anios: ResumenAnio[]; tramos: TramoFaltante[] } {
  const mesCese = request.fecha_cese.slice(0, 7)
  const candidatos = [
    mesDeLos18(request.afiliado.fecha_nacimiento),
    ...request.servicios.map((sv) => sv.desde.slice(0, 7)),
    ...(request.remuneraciones ?? []).map((rem) => rem.periodo),
  ]
  const desde = candidatos.reduce((menor, actual) => (actual < menor ? actual : menor), mesCese)
  const hasta = mesCese < desde ? desde : mesCese

  const depPorMes = new Set<string>()
  const autPorMes = new Set<string>()
  const morPorMes = new Set<string>()
  for (const sv of request.servicios) {
    if (!sv.con_aportes) continue
    const fin = sv.hasta.slice(0, 7) > hasta ? hasta : sv.hasta.slice(0, 7)
    for (const p of mesesEntre(sv.desde.slice(0, 7), fin)) {
      if (sv.moratoria) morPorMes.add(p)
      else if (sv.tipo === 'autonomo') autPorMes.add(p)
      else depPorMes.add(p)
    }
  }
  const remDepPorMes = new Set<string>()
  const remAutPorMes = new Set<string>()
  for (const rem of request.remuneraciones ?? []) {
    if (rem.tipo === 'autonomo') remAutPorMes.add(rem.periodo)
    else remDepPorMes.add(rem.periodo)
  }

  const porAnio = new Map<number, Omit<ResumenAnio, 'diagnostico'>>()
  const tramos: TramoFaltante[] = []
  let tramoActual: { desde: string; hasta: string; meses: number; tipo: TramoFaltante['tipo'] } | undefined

  const cerrarTramo = () => {
    if (!tramoActual) return
    tramos.push({
      ...tramoActual,
      posibleMoratoria: tramoActual.tipo === 'Sin servicios (bache)'
        ? ventanaMoratoriaTramo(tramoActual.desde, tramoActual.hasta, request.afiliado.fecha_nacimiento)
        : 'Cargar recibos / certificación de servicios (tiene servicio declarado)',
    })
    tramoActual = undefined
  }

  for (const p of mesesEntre(desde, hasta)) {
    const anio = Number(p.slice(0, 4))
    const fila = porAnio.get(anio) ?? { anio, dependencia: 0, autonomo: 0, moratoria: 0, remuneraciones: 0, baches: 0 }
    const tieneDep = depPorMes.has(p)
    const tieneAut = autPorMes.has(p)
    const tieneMor = morPorMes.has(p)
    const tieneRem = remDepPorMes.has(p) || remAutPorMes.has(p)
    if (tieneDep) fila.dependencia += 1
    if (tieneAut) fila.autonomo += 1
    if (tieneMor) fila.moratoria += 1
    if (tieneRem) fila.remuneraciones += 1
    const sinAportes = !tieneDep && !tieneAut && !tieneMor
    if (sinAportes && !tieneRem) fila.baches += 1
    porAnio.set(anio, fila)

    const tipoTramo: TramoFaltante['tipo'] | undefined = sinAportes
      ? 'Sin servicios (bache)'
      : tieneDep && !remDepPorMes.has(p)
        ? 'Dependencia sin remuneración cargada'
        : undefined
    if (!tipoTramo) {
      cerrarTramo()
    } else if (tramoActual && tramoActual.tipo === tipoTramo && sumarMeses(tramoActual.hasta, 1) === p) {
      tramoActual.hasta = p
      tramoActual.meses += 1
    } else {
      cerrarTramo()
      tramoActual = { desde: p, hasta: p, meses: 1, tipo: tipoTramo }
    }
  }
  cerrarTramo()

  const anios: ResumenAnio[] = [...porAnio.values()].map((fila) => {
    const notas: string[] = []
    if (fila.baches > 0) notas.push(`${fila.baches} ${fila.baches === 1 ? 'mes' : 'meses'} sin servicio ni aporte (${ventanaMoratoriaTramo(`${fila.anio}-01`, `${fila.anio}-12`, request.afiliado.fecha_nacimiento)})`)
    if (fila.dependencia > fila.remuneraciones) notas.push('Dependencia declarada con meses sin remuneración cargada')
    if (notas.length === 0) notas.push('Aportes completos en el período')
    return { ...fila, diagnostico: notas.join(' · ') }
  })

  return { desde, hasta, anios, tramos }
}

/** Qué quiere decir «Al cese» en la columna «¿Topeada?». */
function notaDelTopeAlCese({ meses_con_tope_al_cese: meses, tope_al_cese: tope }: Detalle) {
  if (!meses || !tope) return ''
  return `«Al cese»: la remuneración ya actualizada pasaba la base imponible máxima del cese (${formatPesos(tope)}) y se tomó esa base. Es el tope de la Res. SSS 3/2021 art. 4 (antes, Res. SSS 6/2009 art. 14).`
}

/** Qué son las dos columnas de la renta de autónomo. */
function notaDelExcedente({ meses_con_excedente: meses, tope_al_cese: tope }: Detalle) {
  if (!meses || !tope) return ''
  return `«Excedente descontado»: en ese mes también aportó como autónomo y la suma pasaba la base imponible máxima del cese (${formatPesos(tope)}). El excedente se descuenta de las dos, en proporción, y la última columna es lo que queda (Decreto 679/95 art. 24 ap. 5 c); Res. SSS 3/2021 art. 4 ap. 7).`
}

function notaDeLaMoneda({ meses }: Detalle) {
  const cuantos = meses.filter(({ originales }) => originales).length
  return cuantos && `${cuantos === 1 ? 'En 1 mes, lo declarado está' : `En ${cuantos} meses, lo declarado está`} en la moneda de su época. Se pasó a pesos con la paridad de cada cambio de moneda y sin redondear: por eso lo que se toma tiene más decimales.`
}

/** La hoja «Remuneraciones»: el promedio mes por mes, con la marca, los datos del caso y las notas. */
export function hojaRemuneraciones({ result, request, nombre, criterio, vista }: DatosDelDetalle, hoy = new Date()) {
  const detalle = result.detalle_promedio
  const { columnas, anchos, encabezados, conRenta } = tablaDe(detalle)
  const paso = result.trazabilidad.find(({ paso }) => paso === 'Promedio de remuneraciones actualizado')
  const persona = request
    ? `${sexos[request.afiliado.sexo]} · ${aniosCumplidos(request.afiliado.fecha_nacimiento, request.fecha_cese)} años al cese`
    : '—'
  const resumen = [
    `${detalle.meses_computados} de 120`,
    detalle.meses_con_tope ? `${detalle.meses_con_tope} con tope` : '',
    detalle.meses_con_tope_al_cese ? `${detalle.meses_con_tope_al_cese} con tope al cese` : '',
    detalle.meses_con_excedente ? `${detalle.meses_con_excedente} con excedente` : '',
    detalle.meses_con_sac ? `${detalle.meses_con_sac} con SAC` : '',
  ].filter(Boolean).join(' · ')
  const subtitulo = vista === 'ultimos_10_anios'
    ? 'Los últimos 10 años calendario previos al cese (120 meses) · Ley 24.241 art. 24 inc. a) · Res. SSS 3/2021'
    : 'Las últimas 120 remuneraciones hasta el cese · Ley 24.241 art. 24 inc. a) · Decreto 679/95 art. 24 ap. 2 · Res. SSS 3/2021'

  const data: Row[] = [
    // La marca va como imagen arriba a la izquierda; el título, a su derecha.
    [null, null, null, {
      value: 'Detalle del promedio de las remuneraciones', columnSpan: 6, fontSize: 16, fontWeight: 'bold',
      textColor: TINTA, alignVertical: 'bottom', height: 30,
    }, null, null, null, null, null],
    [null, null, null, {
      value: subtitulo, columnSpan: 6,
      fontSize: 10, textColor: GRIS, alignVertical: 'top', height: 20,
    }, null, null, null, null, null],
    Array.from({ length: columnas }, (_, i): CellObject => ({ value: '', bottomBorderColor: MORADO, bottomBorderStyle: 'medium', ...(i === 0 ? { height: 10 } : {}) })),
    [...dato('Caso', { value: nombre || 'Sin nombre' }), null, ...dato('Cese', { value: request ? formatIsoDate(request.fecha_cese) : '—' })],
    [...dato('Afiliado', { value: persona }), null, ...dato('Alta', { value: formatPeriodo(result.periodo_alta) })],
    [...dato('Período', { value: `${formatPeriodo(detalle.desde)} a ${formatPeriodo(detalle.hasta)}` }), null,
      ...dato('Criterio', { value: criterio ?? 'Coeficientes oficiales' })],
    [...dato('Meses computados', { value: resumen }), null,
      ...dato('Promedio actualizado', { value: Number(detalle.promedio), type: Number, format: PESOS, textColor: MORADO, fontSize: 13 })],
    filaEntera({ value: '', height: 10 }, columnas),
    encabezados.map((value, i): CellObject => ({
      value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: MORADO, wrap: true,
      align: i === 0 ? 'left' : 'center', alignVertical: 'center', ...(i === 0 ? { height: 34 } : {}),
    })),
    ...detalle.meses.map((mes, i) => filaDeMes(mes, i % 2 === 1, conRenta)),
    Array.from({ length: columnas }, (): CellObject => ({ value: '', topBorderColor: MORADO, topBorderStyle: 'medium' })),
    total('Suma de las remuneraciones actualizadas', pesos(detalle.suma_actualizada), columnas),
    total('Meses computados (el divisor)', { value: detalle.meses_computados, type: Number, format: '0' }, columnas),
    total('Promedio actualizado', pesos(detalle.promedio), columnas, true),
    filaEntera({ value: '', height: 10 }, columnas),
    ...[
      paso?.formula ? `Cómo se actualiza: ${paso.formula}.` : '',
      'Cada importe está redondeado al centavo. La suma y el promedio se calculan con los valores sin redondear, así la columna puede diferir en unos centavos.',
      'Un mes sin remuneración en relación de dependencia no entra en el promedio. Desde 02/1994, cada mes se toma hasta la base imponible máxima.',
      notaDeLaMoneda(detalle),
      notaDelTopeAlCese(detalle),
      notaDelExcedente(detalle),
      `Generado con Iusia el ${hoy.toLocaleDateString('es-AR')} · Datos de ${formatPeriodo(result.version_datos)}. Cada valor lo calculó Iusia; la planilla no recalcula nada.`,
    ].filter(Boolean).map((nota) => filaEntera({ value: nota, fontStyle: 'italic', fontSize: 9, textColor: GRIS, wrap: true, height: 28 }, columnas)),
  ]

  return {
    sheet: 'Remuneraciones',
    data,
    columns: anchos.map((width) => ({ width })),
    stickyRowsCount: FILA_ENCABEZADO,
    showGridLines: false,
    orientation: 'landscape' as const,
  }
}

/** La hoja «Calendario y remuneraciones»: muestra todos los meses desde el inicio de la ventana hasta el cese, explicando los meses vacíos. */
export function hojaCalendarioRemuneraciones({ result, request, nombre, criterio }: DatosDelDetalle, hoy = new Date()) {
  const detalle = result.detalle_promedio
  const { columnas, anchos, encabezados, conRenta } = tablaDe(detalle)
  const paso = result.trazabilidad.find(({ paso }) => paso === 'Promedio de remuneraciones actualizado')
  const persona = request
    ? `${sexos[request.afiliado.sexo]} · ${aniosCumplidos(request.afiliado.fecha_nacimiento, request.fecha_cese)} años al cese`
    : '—'
  const mesCese = request ? request.fecha_cese.slice(0, 7) : detalle.hasta
  const ventana120 = sumarMeses(mesCese, -119)
  const desdeCalendario = detalle.desde < ventana120 ? detalle.desde : ventana120
  const hastaCalendario = detalle.hasta > mesCese ? detalle.hasta : mesCese
  const porPeriodo = new Map(detalle.meses.map((mes) => [mes.periodo, mes]))
  const periodos = mesesEntre(desdeCalendario, hastaCalendario)
  const filasMes = periodos.map((periodo, i) => {
    const mes = porPeriodo.get(periodo) ?? { periodo, computa: false as const }
    return filaDeMes(mes, i % 2 === 1, conRenta, estadoMesVacio(periodo, request))
  })
  const resumen = [
    `${detalle.meses_computados} de 120 (${periodos.length} meses en calendario)`,
    detalle.meses_con_tope ? `${detalle.meses_con_tope} con tope` : '',
    detalle.meses_con_tope_al_cese ? `${detalle.meses_con_tope_al_cese} con tope al cese` : '',
    detalle.meses_con_excedente ? `${detalle.meses_con_excedente} con excedente` : '',
    detalle.meses_con_sac ? `${detalle.meses_con_sac} con SAC` : '',
  ].filter(Boolean).join(' · ')

  const data: Row[] = [
    [null, null, null, {
      value: 'Calendario completo de remuneraciones y vacíos', columnSpan: 6, fontSize: 16, fontWeight: 'bold',
      textColor: TINTA, alignVertical: 'bottom', height: 30,
    }, null, null, null, null, null],
    [null, null, null, {
      value: 'Últimas 120 remuneraciones efectivas y meses sin aportes hasta el cese · Ley 24.241 art. 24 inc. a) · Decreto 679/95', columnSpan: 6,
      fontSize: 10, textColor: GRIS, alignVertical: 'top', height: 20,
    }, null, null, null, null, null],
    Array.from({ length: columnas }, (_, i): CellObject => ({ value: '', bottomBorderColor: MORADO, bottomBorderStyle: 'medium', ...(i === 0 ? { height: 10 } : {}) })),
    [...dato('Caso', { value: nombre || 'Sin nombre' }), null, ...dato('Cese', { value: request ? formatIsoDate(request.fecha_cese) : '—' })],
    [...dato('Afiliado', { value: persona }), null, ...dato('Alta', { value: formatPeriodo(result.periodo_alta) })],
    [...dato('Calendario', { value: `${formatPeriodo(desdeCalendario)} a ${formatPeriodo(hastaCalendario)}` }), null,
      ...dato('Criterio', { value: criterio ?? 'Coeficientes oficiales' })],
    [...dato('Meses computados', { value: resumen }), null,
      ...dato('Promedio actualizado', { value: Number(detalle.promedio), type: Number, format: PESOS, textColor: MORADO, fontSize: 13 })],
    filaEntera({ value: '', height: 10 }, columnas),
    encabezados.map((value, i): CellObject => ({
      value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: MORADO, wrap: true,
      align: i === 0 ? 'left' : 'center', alignVertical: 'center', ...(i === 0 ? { height: 34 } : {}),
    })),
    ...filasMes,
    Array.from({ length: columnas }, (): CellObject => ({ value: '', topBorderColor: MORADO, topBorderStyle: 'medium' })),
    total('Suma de las remuneraciones actualizadas', pesos(detalle.suma_actualizada), columnas),
    total('Meses computados (el divisor)', { value: detalle.meses_computados, type: Number, format: '0' }, columnas),
    total('Promedio actualizado', pesos(detalle.promedio), columnas, true),
    filaEntera({ value: '', height: 10 }, columnas),
    ...[
      paso?.formula ? `Cómo se actualiza: ${paso.formula}.` : '',
      'Los meses sin remuneración en relación de dependencia no entran en el promedio y muestran si corresponden a otro régimen, falta de carga o bache de servicios.',
      notaDeLaMoneda(detalle),
      notaDelTopeAlCese(detalle),
      notaDelExcedente(detalle),
      `Generado con Iusia el ${hoy.toLocaleDateString('es-AR')} · Datos de ${formatPeriodo(result.version_datos)}. Cada valor lo calculó Iusia; la planilla no recalcula nada.`,
    ].filter(Boolean).map((nota) => filaEntera({ value: nota, fontStyle: 'italic', fontSize: 9, textColor: GRIS, wrap: true, height: 28 }, columnas)),
  ]

  return {
    sheet: 'Calendario y remuneraciones',
    data,
    columns: anchos.map((width) => ({ width })),
    stickyRowsCount: FILA_ENCABEZADO,
    showGridLines: false,
    orientation: 'landscape' as const,
  }
}

const nombresRegimenMoratoria: Record<Moratoria['opciones'][number]['regimen'], string> = {
  ley_24476: 'Ley 24.476 (hasta 09/1993)',
  ley_27705_unidad_pago: 'Ley 27.705 · Unidad de Pago (hasta 12/2008)',
  ley_27705_ucap: 'Ley 27.705 · UCAP (hasta 03/2012)',
}

/** La hoja «Baches y moratoria»: resumen por año, tramos faltantes y opciones evaluadas por /v1/moratoria. */
export function hojaBachesYMoratoria({ result, request, nombre, moratoria }: DatosDelDetalle, hoy = new Date()) {
  const cols = 7
  const encabezado = (titulos: string[]): Row => titulos.map((value): CellObject => ({
    value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: MORADO, alignVertical: 'center', wrap: true, height: 26,
  }))
  const fila = (celdas: (string | number)[], par: boolean): Row => celdas.map((value): CellObject => ({
    value,
    ...(typeof value === 'number' ? { type: Number, format: '0', align: 'center' as const } : { align: 'left' as const }),
    ...(par ? { backgroundColor: LILA_FILA } : {}),
    bottomBorderColor: LILA_LINEA,
    bottomBorderStyle: 'thin',
    alignVertical: 'top',
    wrap: true,
  }))
  const tituloBloque = (texto: string): Row => [
    { value: texto, columnSpan: cols, fontWeight: 'bold', fontSize: 12, textColor: TINTA, height: 24, alignVertical: 'bottom' },
    ...Array.from({ length: cols - 1 }, () => null),
  ]

  const analisis = request ? analizarBaches(request) : undefined
  const data: Row[] = [
    [{ value: 'Baches de aportes, servicios y moratoria posible', columnSpan: cols, fontSize: 15, fontWeight: 'bold', textColor: TINTA, height: 28 },
      ...Array.from({ length: cols - 1 }, () => null)],
    [{ value: `Caso: ${nombre || 'Sin nombre'} · Cese: ${request ? formatIsoDate(request.fecha_cese) : '—'} · Generado el ${hoy.toLocaleDateString('es-AR')}`, columnSpan: cols, fontSize: 10, textColor: GRIS, height: 20 },
      ...Array.from({ length: cols - 1 }, () => null)],
  ]

  if (moratoria) {
    data.push(
      tituloBloque('Planificación oficial de moratoria (POST /v1/moratoria)'),
      encabezado(['Meses con aportes', 'Meses exigidos', 'Meses faltantes', 'Edad al solicitar', 'Edad exigida', 'Faltantes tras el plan', 'Observación']),
      fila([
        moratoria.meses_con_aportes,
        moratoria.meses_exigidos,
        moratoria.meses_faltantes,
        moratoria.edad_al_solicitar,
        moratoria.edad_exigida,
        moratoria.meses_faltantes_tras_el_plan,
        moratoria.meses_faltantes === 0 ? 'Cumple 30 años con los servicios cargados' : 'Ver regímenes evaluados debajo',
      ], false),
      encabezado(['Régimen', 'Estado', 'Disponibles', 'En plan', 'Tramos propuestos', 'Deuda / Cuotas', 'Norma y detalle']),
      ...moratoria.opciones.map((opcion, i) => {
        const tramosTexto = opcion.tramos.length
          ? opcion.tramos.map((t) => `${formatPeriodo(t.desde)} a ${formatPeriodo(t.hasta)} (${t.meses} m)`).join('; ')
          : '—'
        const deudaCuotas = opcion.deuda
          ? `${opcion.deuda}${opcion.cuotas && opcion.cuota ? ` (${opcion.cuotas} × $ ${opcion.cuota})` : ''}`
          : 'Sin deuda calculada'
        return fila([
          nombresRegimenMoratoria[opcion.regimen],
          opcion.disponible ? 'Disponible' : 'No disponible',
          opcion.meses_disponibles,
          opcion.meses_a_regularizar,
          tramosTexto,
          deudaCuotas,
          `${opcion.motivo} (${opcion.norma})`,
        ], i % 2 === 1)
      }),
    )
  }

  if (analisis) {
    data.push(
      tituloBloque(`Resumen por año calendario (${formatPeriodo(analisis.desde)} a ${formatPeriodo(analisis.hasta)})`),
      encabezado(['Año', 'Dependencia (meses)', 'Autónomo (meses)', 'Moratoria (meses)', 'Remuneraciones cargadas', 'Meses sin aportes', 'Diagnóstico']),
      ...analisis.anios.map((item, i) => fila([
        item.anio, item.dependencia, item.autonomo, item.moratoria, item.remuneraciones, item.baches, item.diagnostico,
      ], i % 2 === 1)),
      tituloBloque('Tramos con faltantes de servicios o remuneraciones'),
      encabezado(['Desde', 'Hasta', 'Meses', 'Situación', 'Posible moratoria / acción', 'Detalle', 'Datos']),
      ...(analisis.tramos.length > 0
        ? analisis.tramos.map((tramo, i) => fila([
            formatPeriodo(tramo.desde),
            formatPeriodo(tramo.hasta),
            tramo.meses,
            tramo.tipo,
            tramo.posibleMoratoria,
            tramo.tipo === 'Sin servicios (bache)' ? 'Meses sin servicios con aportes declarados' : 'Falta remuneración en relación de dependencia',
            `Datos hasta ${formatPeriodo(result.version_datos)}`,
          ], i % 2 === 1))
        : [fila(['—', '—', 0, 'Sin faltantes', 'No se detectaron baches ni meses sin remuneración', '', ''], false)]),
    )
  }

  return {
    sheet: 'Baches y moratoria',
    data,
    columns: [24, 16, 14, 16, 26, 22, 44].map((width) => ({ width })),
    stickyRowsCount: 2,
    showGridLines: false,
    orientation: 'landscape' as const,
  }
}

/** La hoja «Trazabilidad»: cada paso del haber, con su fórmula, su norma y su fuente. */
export function hojaTrazabilidad(result: Result) {
  const encabezado = ['Paso', 'Valor', 'Fórmula', 'Norma', 'Fuente'].map((value): CellObject => ({
    value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: MORADO, alignVertical: 'center', height: 26,
  }))
  const filas = result.trazabilidad.map(({ paso, valor, unidad, formula, norma, fuente }, i): Row => {
    const fondo: CellObject = {
      ...(i % 2 === 1 ? { backgroundColor: LILA_FILA } : {}), bottomBorderColor: LILA_LINEA, bottomBorderStyle: 'thin',
      alignVertical: 'top', wrap: true,
    }
    return [
      { ...fondo, value: paso, fontWeight: 'bold', textColor: TINTA },
      unidad === 'pesos' ? pesos(valor, fondo) : { ...fondo, value: valor },
      { ...fondo, value: formula, textColor: GRIS },
      { ...fondo, value: norma },
      { ...fondo, value: fuente ?? '' },
    ]
  })
  return {
    sheet: 'Trazabilidad',
    data: [encabezado, ...filas],
    columns: [34, 18, 60, 34, 34].map((width) => ({ width })),
    stickyRowsCount: 1,
    showGridLines: false,
    orientation: 'landscape' as const,
  }
}

export function nombreDelArchivo(result: Result & { detalle_promedio: Detalle }, vista: VistaRemuneraciones = 'efectivas') {
  const prefijo = vista === 'ultimos_10_anios'
    ? 'iusia-remuneraciones-10-anios'
    : vista === 'completo_baches'
      ? 'iusia-remuneraciones-completo'
      : 'iusia-remuneraciones'
  return `${prefijo}-${result.detalle_promedio.hasta}.xlsx`
}

/** El libro completo, con la marca de Iusia en la primera hoja. La librería va en su propio chunk. */
export async function libroRemuneraciones(datos: DatosDelDetalle) {
  const [{ default: writeExcelFile }, logo] = await Promise.all([import('write-excel-file/browser'), logoIusiaPng()])
  const primeraHoja = datos.vista === 'completo_baches'
    ? hojaCalendarioRemuneraciones(datos)
    : hojaRemuneraciones(datos)
  const imagen = logo && {
    content: logo, contentType: 'image/png', width: ANCHO_LOGO, height: ALTO_LOGO, dpi: 96,
    anchor: { row: 1, column: 1 }, offsetX: 6, offsetY: 4, title: 'Iusia',
  }
  const hojas = [
    { ...primeraHoja, ...(imagen ? { images: [imagen] } : {}) },
    ...(datos.vista === 'completo_baches' ? [hojaBachesYMoratoria(datos)] : []),
    hojaTrazabilidad(datos.result),
    ...stepValuesSheets(datos.result.trazabilidad).map(workbookSheet),
    ...criteriaSheets(
      [datos.criterio ?? 'Haber inicial', datos.result],
      ['Moratoria', datos.vista === 'completo_baches' ? datos.moratoria : undefined],
    ).map(workbookSheet),
  ]
  return writeExcelFile(hojas, { fontFamily: 'Calibri', fontSize: 11 }).toBlob()
}
