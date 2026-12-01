import type { components } from '../../api/schema'

type DecimalCell = { decimal: string; format: string }
type Cell = string | number | DecimalCell
type Trace = components['schemas']['Paso']
type InitialResult = components['schemas']['HaberInicialResultado']
type MovementResult = components['schemas']['MovilidadResultado']
type LiquidationResult = components['schemas']['LiquidacionResultado']

export type ReportSheet = {
  name: string
  headers: string[]
  widths: number[]
  rows: Cell[][]
}

export type WorkbookReport = {
  filename: string
  sheets: ReportSheet[]
}

const money = (decimal: string): DecimalCell => ({ decimal, format: '"$" #,##0.00' })
const percentage = (decimal: string): DecimalCell => ({ decimal, format: '0.00" %"' })
const decimalCell = (decimal: string): DecimalCell => ({
  decimal,
  format: decimal.includes('.') ? '0.' + '0'.repeat(decimal.split('.')[1].length) : '0',
})

const yes = (condition: boolean) => condition ? 'Sí' : 'No'

function summary(title: string, version: string, rows: Cell[][], mock: boolean): ReportSheet {
  return {
    name: 'Resumen', headers: ['Concepto', 'Valor'], widths: [34, 68],
    rows: [
      ['Informe', title],
      ['Versión de datos', version],
      ['Origen', mock ? 'Demostración · Ejemplo ilustrativo del contrato' : 'Motor de Iusia'],
      ...rows,
    ],
  }
}

function traceSheet(steps: Trace[]): ReportSheet {
  return {
    name: 'Trazabilidad',
    headers: ['Paso', 'Valor', 'Unidad', 'Fórmula', 'Norma', 'Fuente', 'URL de la fuente'],
    widths: [36, 22, 16, 62, 52, 35, 62],
    rows: steps.map((step) => [
      step.paso,
      step.unidad === 'pesos' ? money(step.valor) : step.valor,
      step.unidad,
      step.formula,
      step.norma,
      step.fuente ?? '',
      step.fuente_url ?? '',
    ]),
  }
}

function warningSheets(warnings: string[]): ReportSheet[] {
  return warnings.length > 0 ? [{
    name: 'Advertencias', headers: ['Advertencia del motor'], widths: [100], rows: warnings.map((warning) => [warning]),
  }] : []
}

export function initialReport(result: InitialResult, mock: boolean): WorkbookReport {
  return {
    filename: `iusia-haber-inicial-${result.periodo_alta}.xlsx`,
    sheets: [
      summary('Haber inicial', result.version_datos, [
        ['Período de alta', result.periodo_alta],
        ['Haber inicial bruto', money(result.haber_inicial)],
        ['Haber sin topes', money(result.haber_sin_topes)],
        ['Haber mínimo', money(result.haber_minimo)],
        ['Haber máximo', money(result.haber_maximo)],
        ['Tope aplicado', { ninguno: 'Ninguno', minimo: 'Mínimo', maximo: 'Máximo' }[result.tope_aplicado]],
        ['Promedio actualizado', money(result.promedio_actualizado)],
        ['Años computados', result.anios_computados.total],
      ], mock),
      {
        name: 'Componentes', headers: ['Componente', 'Importe', 'Años computados'], widths: [36, 22, 22],
        rows: [
          ['Prestación Básica Universal (PBU)', money(result.componentes.pbu), ''],
          ['Prestación Compensatoria (PC)', money(result.componentes.pc), result.anios_computados.pc],
          ['Prestación Adicional por Permanencia (PAP)', money(result.componentes.pap), result.anios_computados.pap],
        ],
      },
      {
        name: 'Requisitos', headers: ['Requisito', 'Cumple', 'Detalle'], widths: [34, 14, 75],
        rows: result.requisitos.map(({ requisito, cumple, detalle }) => [requisito, yes(cumple), detalle]),
      },
      traceSheet(result.trazabilidad),
      ...warningSheets(result.advertencias),
    ],
  }
}

export function movementReport(legal: MovementResult, judicial: MovementResult | undefined, mock: boolean): WorkbookReport {
  const scenarios = [['Criterio legal', legal]] as [string, MovementResult][]
  if (judicial) scenarios.push(['Con tramos de sentencia', judicial])

  return {
    filename: `iusia-movilidad-${legal.periodo_final}.xlsx`,
    sheets: [
      summary('Movilidad previsional', legal.version_datos, [
        ['Período base', legal.periodo_base],
        ['Haber de partida', money(legal.haber_base)],
        ['Período final', legal.periodo_final],
        ...scenarios.flatMap(([name, result]): Cell[][] => [
          [name, money(result.haber_final)],
          [`Variación acumulada · ${name}`, percentage(result.variacion_acumulada)],
        ]),
      ], mock),
      {
        name: 'Detalle mensual',
        headers: ['Escenario', 'Período', 'Fórmula', 'Movilidad', 'Haber', 'Norma', 'Fuente'],
        widths: [28, 15, 20, 15, 22, 56, 44],
        rows: scenarios.flatMap(([name, result]) => result.meses.map((month) => [
          name, month.periodo, month.formula, percentage(month.movilidad), money(month.haber), month.norma, month.fuente,
        ])),
      },
    ],
  }
}

export function liquidationReport(result: LiquidationResult, mock: boolean): WorkbookReport {
  return {
    filename: 'iusia-liquidacion.xlsx',
    sheets: [
      summary('Liquidación de sentencia', result.version_datos, [
        ['Capital', money(result.totales.capital)],
        ['Intereses', money(result.totales.intereses)],
        ['Total de liquidación', money(result.totales.total)],
        ['Primer período vigente', result.prescripcion.periodo_desde],
        ['Criterio de prescripción', result.prescripcion.criterio],
        ['Tope aplicado', yes(result.tope.aplicado)],
        ['Quita máxima', percentage(result.tope.quita_maxima)],
        ['La quita alcanza el umbral', yes(result.tope.supera_umbral)],
      ], mock),
      {
        name: 'Detalle mensual',
        headers: ['Período', 'Percibido', 'Reajustado', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Prescripto', 'Tope aplicado'],
        widths: [15, 21, 21, 20, 23, 20, 22, 15, 17],
        rows: result.meses.map((month) => [
          month.periodo, money(month.haber_cobrado), money(month.haber_reajustado), money(month.diferencia),
          decimalCell(month.coeficiente_interes), money(month.interes), money(month.total),
          yes(month.prescripto), yes(month.tope_aplicado),
        ]),
      },
      traceSheet(result.trazabilidad),
      ...warningSheets(result.advertencias),
    ],
  }
}
