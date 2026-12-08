import type { CellObject, Row } from 'write-excel-file/browser'
import type { components } from '../../api/schema'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { aniosCumplidos } from '../haber-inicial/caseSummaryData'
import { ALTO_LOGO, ANCHO_LOGO, logoIusiaPng } from './logoIusia'

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
type Detalle = components['schemas']['DetallePromedio']
type Mes = components['schemas']['MesDelPromedio']

/** Lo que hace falta para la planilla: el resultado con su detalle y, si están, la solicitud y el nombre del caso. */
export interface DatosDelDetalle {
  result: Result & { detalle_promedio: Detalle }
  request?: Request
  nombre?: string
  criterio?: string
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
const COLUMNAS = 9
const ANCHOS = [12, 18, 15, 18, 18, 10, 18, 16, 20]
const ENCABEZADOS = [
  'Período', 'Remuneración declarada', 'SAC informado', 'Remuneración computable', 'Base imponible máxima',
  '¿Topeada?', 'Remuneración tomada', 'Coeficiente al cese', 'Remuneración actualizada',
]
/** La fila del encabezado de la tabla: todo lo de arriba queda fijo al bajar. */
const FILA_ENCABEZADO = 9

const vacia = (): CellObject => ({ value: '' })
const pesos = (monto: string | undefined, extra: CellObject = {}): CellObject =>
  monto === undefined ? { ...vacia(), ...extra } : { value: Number(monto), type: Number, format: PESOS, ...extra }

/** Una fila que ocupa todo el ancho, para títulos y notas. */
function filaEntera(celda: CellObject): Row {
  return [{ ...celda, columnSpan: COLUMNAS }, ...Array.from({ length: COLUMNAS - 1 }, () => null)]
}

function dato(etiqueta: string, valor: CellObject): Row {
  return [
    { value: etiqueta, textColor: GRIS, fontSize: 10, alignVertical: 'center' },
    { columnSpan: 3, textColor: TINTA, fontWeight: 'bold', alignVertical: 'center', ...valor }, null, null,
  ]
}

function filaDeMes(mes: Mes, par: boolean): Row {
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
        ...fondo, columnSpan: COLUMNAS - 1, fontStyle: 'italic', textColor: GRIS,
        value: 'Sin remuneración en relación de dependencia: no entra en el promedio',
      },
      ...Array.from({ length: COLUMNAS - 2 }, () => null),
    ]
  }
  const topeada = Boolean(mes.topeada)
  return [
    periodo,
    pesos(mes.remuneracion, fondo),
    pesos(mes.sac, fondo),
    pesos(mes.computable, fondo),
    mes.tope === undefined
      ? { ...fondo, value: 'Sin tope', fontStyle: 'italic', textColor: GRIS, align: 'right' }
      : pesos(mes.tope, fondo),
    topeada
      ? { ...fondo, value: 'Sí', align: 'center', fontWeight: 'bold', backgroundColor: AMBAR, textColor: AMBAR_TEXTO }
      : { ...fondo, value: 'No', align: 'center', textColor: GRIS },
    pesos(mes.tomada, fondo),
    // El coeficiente llega con 12 decimales: la celda los guarda todos y muestra 6.
    { ...fondo, value: Number(mes.coeficiente), type: Number, format: '0.000000' },
    pesos(mes.actualizada, { ...fondo, fontWeight: 'bold', textColor: TINTA }),
  ]
}

function total(etiqueta: string, valor: CellObject, destacado = false): Row {
  const estilo: CellObject = destacado
    ? { backgroundColor: LILA_FUERTE, fontWeight: 'bold', textColor: MORADO, fontSize: 12 }
    : { fontWeight: 'bold', textColor: TINTA }
  return [
    { ...estilo, value: etiqueta, columnSpan: COLUMNAS - 1, align: 'right', alignVertical: 'center', height: destacado ? 24 : 20 },
    ...Array.from({ length: COLUMNAS - 2 }, () => null),
    { ...estilo, alignVertical: 'center', ...valor },
  ]
}

const sexos = { mujer: 'Mujer', varon: 'Varón' } as const

/** La hoja «Remuneraciones»: el promedio mes por mes, con la marca, los datos del caso y las notas. */
export function hojaRemuneraciones({ result, request, nombre, criterio }: DatosDelDetalle, hoy = new Date()) {
  const detalle = result.detalle_promedio
  const paso = result.trazabilidad.find(({ paso }) => paso === 'Promedio de remuneraciones actualizado')
  const persona = request
    ? `${sexos[request.afiliado.sexo]} · ${aniosCumplidos(request.afiliado.fecha_nacimiento, request.fecha_cese)} años al cese`
    : '—'
  const resumen = [
    `${detalle.meses_computados} de 120`,
    detalle.meses_con_tope ? `${detalle.meses_con_tope} con tope` : '',
    detalle.meses_con_sac ? `${detalle.meses_con_sac} con SAC` : '',
  ].filter(Boolean).join(' · ')

  const data: Row[] = [
    // La marca va como imagen arriba a la izquierda; el título, a su derecha.
    [null, null, null, {
      value: 'Detalle del promedio de las remuneraciones', columnSpan: 6, fontSize: 16, fontWeight: 'bold',
      textColor: TINTA, alignVertical: 'bottom', height: 30,
    }, null, null, null, null, null],
    [null, null, null, {
      value: 'Los 120 meses anteriores al cese · Ley 24.241 art. 24 inc. a) · Res. SSS 3/2021', columnSpan: 6,
      fontSize: 10, textColor: GRIS, alignVertical: 'top', height: 20,
    }, null, null, null, null, null],
    Array.from({ length: COLUMNAS }, (_, i): CellObject => ({ value: '', bottomBorderColor: MORADO, bottomBorderStyle: 'medium', ...(i === 0 ? { height: 10 } : {}) })),
    [...dato('Caso', { value: nombre || 'Sin nombre' }), null, ...dato('Cese', { value: request ? formatIsoDate(request.fecha_cese) : '—' })],
    [...dato('Afiliado', { value: persona }), null, ...dato('Alta', { value: formatPeriodo(result.periodo_alta) })],
    [...dato('Período', { value: `${formatPeriodo(detalle.desde)} a ${formatPeriodo(detalle.hasta)}` }), null,
      ...dato('Criterio', { value: criterio ?? 'Coeficientes oficiales' })],
    [...dato('Meses computados', { value: resumen }), null,
      ...dato('Promedio actualizado', { value: Number(detalle.promedio), type: Number, format: PESOS, textColor: MORADO, fontSize: 13 })],
    filaEntera({ value: '', height: 10 }),
    ENCABEZADOS.map((value, i): CellObject => ({
      value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: MORADO, wrap: true,
      align: i === 0 ? 'left' : 'center', alignVertical: 'center', ...(i === 0 ? { height: 34 } : {}),
    })),
    ...detalle.meses.map((mes, i) => filaDeMes(mes, i % 2 === 1)),
    Array.from({ length: COLUMNAS }, (): CellObject => ({ value: '', topBorderColor: MORADO, topBorderStyle: 'medium' })),
    total('Suma de las remuneraciones actualizadas', pesos(detalle.suma_actualizada)),
    total('Meses computados (el divisor)', { value: detalle.meses_computados, type: Number, format: '0' }),
    total('Promedio actualizado', pesos(detalle.promedio), true),
    filaEntera({ value: '', height: 10 }),
    ...[
      paso?.formula ? `Cómo se actualiza: ${paso.formula}.` : '',
      'Cada importe está redondeado al centavo. La suma y el promedio se calculan con los valores sin redondear, así la columna puede diferir en unos centavos.',
      'Un mes sin remuneración en relación de dependencia no entra en el promedio. Desde 02/1994, cada mes se toma hasta la base imponible máxima.',
      `Generado con Iusia el ${hoy.toLocaleDateString('es-AR')} · Datos de ${formatPeriodo(result.version_datos)}. Cada valor lo calculó Iusia; la planilla no recalcula nada.`,
    ].filter(Boolean).map((nota) => filaEntera({ value: nota, fontStyle: 'italic', fontSize: 9, textColor: GRIS, wrap: true, height: 28 })),
  ]

  return {
    sheet: 'Remuneraciones',
    data,
    columns: ANCHOS.map((width) => ({ width })),
    stickyRowsCount: FILA_ENCABEZADO,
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

export function nombreDelArchivo(result: Result & { detalle_promedio: Detalle }) {
  return `iusia-remuneraciones-${result.detalle_promedio.hasta}.xlsx`
}

/** El libro completo, con la marca de Iusia en la hoja de remuneraciones. La librería va en su propio chunk. */
export async function libroRemuneraciones(datos: DatosDelDetalle) {
  const [{ default: writeExcelFile }, logo] = await Promise.all([import('write-excel-file/browser'), logoIusiaPng()])
  const remuneraciones = hojaRemuneraciones(datos)
  const imagen = logo && {
    content: logo, contentType: 'image/png', width: ANCHO_LOGO, height: ALTO_LOGO, dpi: 96,
    anchor: { row: 1, column: 1 }, offsetX: 6, offsetY: 4, title: 'Iusia',
  }
  return writeExcelFile([
    { ...remuneraciones, ...(imagen ? { images: [imagen] } : {}) },
    hojaTrazabilidad(datos.result),
  ], { fontFamily: 'Calibri', fontSize: 11 }).toBlob()
}
