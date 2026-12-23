import type { components } from '../../api/schema'
import { formatIsoDate } from '../../lib/format'
import type { Insumo } from '../../lib/valoresOficiales'
import { currencies } from '../calculadoras/monedas'
import { accessRoutes, criteria } from '../caso/caseLabels'
import { computedActivityName, differentialDetails, differentialTitle } from '../caso/differentialRegime'
import { regimeDetails, regimeLabels, scopeLabels } from '../caso/specialRegime'
import { criterionLabels, equivalentYears, isEquivalence, supportLabels, viaLabel } from '../haber-inicial/haberLabels'
import { fundName } from '../caso/serviceFund'
import { resumenDeCajas } from '../reciprocidad/reciprocidad'
import { condicionesDeVia, estadoVia, importeDeVia, requisitosDeVia } from '../derecho/evaluacionVia'
import { tasasInteres } from '../intereses/tasasInteres'
import { nombresDeEscenarios } from '../movilidad/movementDraft'
import { criteriosDeEscenarios, escenariosDelComparativo, revisionDe, sinRegistro, type Escenario } from '../../lib/criterios'
import { promedioDeAutonomo } from '../haber-inicial/caseSummaryData'
import { comparisonAmounts, type InitialCalculation } from '../haber-inicial/initialCalculation'
import type { ResumenSerieCobros } from '../liquidacion/serieCobros'
import { topeLabels } from '../topes/topeLabels'

type DecimalCell = { decimal: string; format: string }
type Cell = string | number | DecimalCell
type Trace = components['schemas']['Paso']
type MovementResult = components['schemas']['MovilidadResultado']
type LiquidationResult = components['schemas']['LiquidacionResultado']
type ComparisonResult = components['schemas']['ComparativoResultado']
type InterestResult = components['schemas']['InteresesResultado']
type UpdateResult = components['schemas']['ActualizacionResultado']
type CurrencyResult = components['schemas']['ConversionMonedaResultado']
type Claim = components['schemas']['CriterioJudicialHaber']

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

const emision = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

/** De qué caso es la planilla y cuándo se emitió, arriba de cada resumen: suelta, tiene que poder atribuirse (E1-08). */
export function conCaso(report: WorkbookReport, caso: string | undefined, version?: string): WorkbookReport {
  return {
    ...report,
    sheets: report.sheets.map((sheet) => (/(^|· )Resumen/.test(sheet.name)
      ? { ...sheet, rows: [
          ['Caso', caso ?? 'Caso sin guardar'], ['Emitido', emision.format(new Date())],
          ...(version ? [['Versión del cálculo', version]] : []), ['Moneda', 'Pesos argentinos'], ...sheet.rows,
        ] }
      : sheet)),
  }
}

const money = (decimal: string): DecimalCell => ({ decimal, format: '"$" #,##0.00' })
const percentage = (decimal: string): DecimalCell => ({ decimal, format: '0.00" %"' })
/** Con los decimales que trae la API, como el 60,515262 % de la simultaneidad. */
const exactPercentage = (decimal: string): DecimalCell => ({
  decimal, format: (decimal.includes('.') ? '0.' + '0'.repeat(decimal.split('.')[1].length) : '0') + '" %"',
})
const decimalCell = (decimal: string): DecimalCell => ({
  decimal,
  format: decimal.includes('.') ? '0.' + '0'.repeat(decimal.split('.')[1].length) : '0',
})

const yes = (condition: boolean) => condition ? 'Sí' : 'No'

/** El nombre de la fila del suplemento lleva lo que informa la API: si aplica, la vía de acceso y los meses. */
function supplementLabel({ aplica, via_acceso, meses_aportes_efectivos }: components['schemas']['SuplementoSmvm']) {
  const details = [
    aplica ? 'aplica' : 'no aplica',
    ...(via_acceso ? ['vía de acceso: ' + accessRoutes[via_acceso]] : []),
    ...(meses_aportes_efectivos !== undefined ? [`${meses_aportes_efectivos} meses con aportes efectivos, informativo`] : []),
  ]
  return `Suplemento del 82 % del SMVM (${details.join('; ')})`
}
const topeNames = { ninguno: 'Ninguno', minimo: 'Mínimo', maximo: 'Máximo' }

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

/** En la planilla no está el título de la sección: la equivalencia se nombra entera. */
const claimName = (criterio: Claim) =>
  (isEquivalence(criterio) ? 'Años diferenciales equivalentes: ' + criterionLabels[criterio.criterio].toLowerCase() : criterionLabels[criterio.criterio])

function traceSheet(steps: Trace[], name = 'Trazabilidad'): ReportSheet {
  return {
    name,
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

/** Un renglón por valor de las tablas oficiales, con el paso o el mes que lo usó (B-12). */
function officialValuesSheets(uses: { nombre: string; insumos?: Insumo[] }[], name = 'Valores oficiales'): ReportSheet[] {
  const rows = uses.flatMap(({ nombre, insumos = [] }) => insumos.flatMap(({ concepto, unidad, norma, fuente, fuente_url, valores }) =>
    valores.map((v): Cell[] => [
      nombre, concepto, v.desde, v.hasta ?? v.desde,
      unidad === 'pesos' ? money(v.valor) : unidad === 'porcentaje' ? percentage(v.valor) : decimalCell(v.valor),
      v.norma ?? norma ?? '', fuente ?? '', v.fuente_url ?? fuente_url ?? '',
    ])))
  return rows.length > 0 ? [{
    name, headers: ['Paso', 'Dato', 'Desde', 'Hasta', 'Valor', 'Norma', 'Fuente', 'URL de la fuente'],
    widths: [38, 32, 13, 13, 22, 52, 48, 62], rows,
  }] : []
}

export const stepValuesSheets = (steps: Trace[], name?: string) =>
  officialValuesSheets(steps.map(({ paso, insumos }) => ({ nombre: paso, insumos })), name)

function warningSheets(warnings: string[], name = 'Advertencias'): ReportSheet[] {
  return warnings.length > 0 ? [{
    name, headers: ['Advertencia del motor'], widths: [100], rows: warnings.map((warning) => [warning]),
  }] : []
}

export function criteriaSheets(...escenarios: Escenario[]): ReportSheet[] {
  const { criterios, faltantes } = criteriosDeEscenarios(...escenarios)
  if (!criterios.length && !faltantes.length) return []
  return [{
    name: 'Criterios',
    headers: ['Criterio de interpretación', 'Estado', 'Norma', 'Qué hace', 'Fuente', 'ID', 'Escenario', 'Responsable', 'Fecha informada', 'Consulta', 'PR', 'Observación', 'Dictamen'],
    widths: [48, 22, 52, 100, 62, 48, 36, 42, 22, 16, 12, 60, 62],
    rows: [
      ...criterios.map(c => {
        const r = revisionDe(c)
        return [
          c.nombre, r.validado ? 'Validado' : 'Sin validar', c.norma, c.descripcion,
          r.fuente ?? 'Sin enlace a la fuente', c.id, c.escenarios.join(' · '), r.responsable,
          r.fecha ?? '', r.issue ? `#${r.issue}` : '', r.pr ? `#${r.pr}` : '', r.motivo ?? '', r.dictamen ?? '',
        ]
      }),
      ...faltantes.map(nombre => ['', 'Sin registro', '', '', '', '', nombre, '', '', '', '', sinRegistro, '']),
    ],
  }]
}

export function initialReport({ result, criterion, comparison }: InitialCalculation, mock: boolean): WorkbookReport {
  const sheets: ReportSheet[] = []
  const autonomo = promedioDeAutonomo(result)
  const special = result.regimen_especial
  const differential = result.regimen_diferencial
  if (criterion && comparison?.result) {
    const alternative = comparison.result
    sheets.push({
      name: 'Comparación', headers: ['Concepto', criteria[criterion], criteria[comparison.criterion]], widths: [30, 26, 26],
      rows: [
        ...comparisonAmounts(result, alternative).map(([label, primaryAmount, alternateAmount]) => [
          label, money(primaryAmount), money(alternateAmount),
        ]),
        ['Tope aplicado', topeNames[result.tope_aplicado], topeNames[alternative.tope_aplicado]],
      ],
    }, traceSheet(alternative.trazabilidad, 'Trazabilidad alternativa'),
    ...stepValuesSheets(alternative.trazabilidad, 'Valores · alternativa'),
    ...warningSheets(alternative.advertencias, 'Advertencias alternativa'))
  }
  return {
    filename: `iusia-haber-inicial-${result.periodo_alta}.xlsx`,
    sheets: [
      summary('Haber inicial', result.version_datos, [
        ['Período de alta', result.periodo_alta],
        ...(!mock && criterion ? [['Criterio de actualización', criteria[criterion]]] : []),
        ...(comparison?.error ? [['Comparación incompleta', criteria[comparison.criterion] + ' · ' + comparison.error]] : []),
        ...(!result.requisitos.length || result.requisitos.some((r) => !r.cumple)
          ? [['Alcance', 'Importe de referencia. La consulta no acredita todos los requisitos.']] : []),
        ['Haber inicial bruto', money(result.haber_inicial)],
        ...(result.reciprocidad ? [['Servicios en otras cajas', `${resumenDeCajas(result.reciprocidad)}. ${result.reciprocidad.explicacion}`]] : []),
        ...(result.total_mensual ? [['Cobro del mes de alta, con suplemento y bono', money(result.total_mensual)]] : []),
        ['Haber sin topes', money(result.haber_sin_topes)],
        ['Haber mínimo', money(result.haber_minimo)],
        ['Haber máximo', money(result.haber_maximo)],
        ['Tope aplicado', topeNames[result.tope_aplicado]],
        [autonomo ? 'Promedio actualizado en dependencia' : 'Promedio actualizado', money(result.promedio_actualizado)],
        ...(autonomo ? [['Promedio de autónomo', money(autonomo)]] : []),
        ...(result.tasa_sustitucion ? [['Tasa de sustitución', exactPercentage(result.tasa_sustitucion)]] : []),
        ['Años computados', result.anios_computados.total],
        ...(special ? [
          ['Régimen especial', regimeLabels[special.regimen]],
          ...(special.metodo === 'simultaneidad' ? [['Método', 'Adicional por simultaneidad']] : []),
          ...regimeDetails(special).map(([label, value, kind]) => [
            label, kind === 'money' ? money(String(value)) : kind === 'percent' ? exactPercentage(String(value)) : value,
          ]),
          ...(special.titulo_ejecucion
            ? [['Título de ejecución', special.titulo_ejecucion.map((scope) => scopeLabels[scope]).join(' · ')]]
            : []),
        ] : []),
        ...(differential ? [
          ['Régimen diferencial', differentialTitle(differential)],
          ...differentialDetails(differential).map(([label, value, kind]) => [
            label, kind === 'decimal' ? decimalCell(String(value)) : kind === 'date' ? formatIsoDate(String(value)) : value,
          ]),
        ] : []),
      ], mock),
      {
        name: 'Componentes', headers: ['Componente', 'Importe', 'Años computados'], widths: [36, 22, 22],
        rows: [
          ['Prestación Básica Universal (PBU)', money(result.componentes.pbu), ''],
          ['Prestación Compensatoria (PC)', money(result.componentes.pc), result.anios_computados.pc],
          ['Prestación Adicional por Permanencia (PAP)', money(result.componentes.pap), result.anios_computados.pap],
        ],
      },
      ...(result.reciprocidad ? [{
        name: 'Cajas', headers: ['Caja', 'Meses con aportes', 'Puede otorgar', 'Norma', 'URL de la fuente'], widths: [52, 20, 16, 62, 62],
        rows: result.reciprocidad.cajas.map(({ caja, nombre, meses, puede_otorgar }) => [
          fundName(caja, nombre), meses, yes(puede_otorgar), result.reciprocidad!.norma, result.reciprocidad!.fuente_url,
        ]),
      }] : []),
      ...(differential?.actividades ? [{
        name: 'Actividades diferenciales',
        headers: ['Actividad', 'Edad exigida', 'Años de servicios exigidos', 'Meses trabajados', 'Meses bonificados', 'Meses computados', 'Años equivalentes'],
        widths: [64, 14, 26, 18, 19, 19, 19],
        rows: differential.actividades.map((activity) => [
          computedActivityName(activity), activity.edad, activity.anios_servicios, activity.meses, activity.meses_bonificados ?? '',
          activity.meses_computados, decimalCell(activity.anios_equivalentes),
        ]),
      }] : []),
      ...(result.suplemento_smvm || result.bono_previsional || result.bonificacion_zona_austral || result.total_mensual ? [{
        name: 'Cobro del mes', headers: ['Concepto', 'Importe', 'Fórmula', 'Norma', 'URL de la fuente'], widths: [34, 20, 72, 52, 62],
        rows: [
          ['Haber inicial', money(result.haber_inicial), '', '', ''],
          ...(result.suplemento_smvm ? [[
            supplementLabel(result.suplemento_smvm),
            money(result.suplemento_smvm.monto), result.suplemento_smvm.formula, result.suplemento_smvm.norma, result.suplemento_smvm.fuente_url,
          ]] : []),
          ...(result.bonificacion_zona_austral ? [[
            'Bonificación por zona austral', money(result.bonificacion_zona_austral.monto), result.bonificacion_zona_austral.formula,
            result.bonificacion_zona_austral.norma, result.bonificacion_zona_austral.fuente_url,
          ]] : []),
          ...(result.bono_previsional ? [[
            'Bono previsional', money(result.bono_previsional.monto), result.bono_previsional.formula,
            result.bono_previsional.norma, result.bono_previsional.fuente_url,
          ]] : []),
          ...(result.bono_previsional?.haber_considerado !== undefined ? [[
            'Haber considerado para el bono', money(result.bono_previsional.haber_considerado), '', '', '',
          ]] : []),
          ...(result.total_mensual ? [['Total del mes', money(result.total_mensual), '', '', '']] : []),
          ...(result.neto_estimado ? [
            ['Aporte al INSSJP', money(result.neto_estimado.aporte_inssjp), result.neto_estimado.formula,
              result.neto_estimado.norma, result.neto_estimado.fuente_url],
            ['Neto estimado', money(result.neto_estimado.neto), result.neto_estimado.advertencias.join(' '), '', ''],
          ] : []),
        ] as Cell[][],
      }] : []),
      ...(result.alternativas?.length ? [{
        name: 'Otras vías', headers: ['Prestación', 'Evaluación', 'Haber de referencia', 'Requisitos evaluados', 'A confirmar', 'Notas', 'Norma', 'URL de la fuente'],
        widths: [36, 25, 24, 80, 80, 70, 44, 62],
        rows: result.alternativas.map((via) => {
          const estado = estadoVia(via)
          const importe = importeDeVia(via)
          return [
            viaLabel(via).titulo,
            estado === 'pendiente' ? 'A confirmar' : estado === 'evaluada' ? 'Cumple lo evaluado' : 'Faltan requisitos',
            importe ? money(importe) : '',
            requisitosDeVia(via).map((r) => `${r.cumple ? 'Cumple' : 'No cumple'} · ${r.requisito}: ${r.detalle}`).join(' '),
            condicionesDeVia(via).join(' '), via.notas.join(' '), via.norma, via.fuente_url,
          ]
        }),
      }] : []),
      ...(result.criterios_judiciales?.length ? [{
        name: 'Reclamos', headers: ['Criterio', 'Precedente', 'Respaldo', 'En contra', 'Norma', 'Haber del reclamo', 'Diferencia por mes', 'Quita', 'Llega al 15 %', 'Años para la PC y la PAP', 'Descripción', 'URL de la fuente'],
        widths: [52, 52, 20, 70, 44, 20, 20, 12, 14, 22, 90, 62],
        rows: result.criterios_judiciales.map((criterio) => [
          claimName(criterio), criterio.precedente, criterio.respaldo ? supportLabels[criterio.respaldo] : 'Corte Suprema',
          criterio.en_contra ?? '', criterio.norma, money(criterio.haber), money(criterio.diferencia),
          exactPercentage(criterio.quita), criterio.alcanza_umbral === undefined ? '' : yes(criterio.alcanza_umbral),
          equivalentYears(criterio) ?? '', criterio.descripcion, criterio.fuente_url ?? '',
        ]),
      }, ...result.criterios_judiciales.filter(({ trazabilidad }) => trazabilidad?.length).map((criterio) => traceSheet(
        criterio.trazabilidad!, criterio.criterio === 'equivalencia_diferencial' ? 'Equivalencia · todos' : 'Equivalencia · excedente',
      ))] : []),
      ...(result.requisitos.length > 0 ? [{
        name: 'Requisitos', headers: ['Requisito', 'Cumple', 'Detalle'], widths: [34, 14, 75],
        rows: result.requisitos.map(({ requisito, cumple, detalle }) => [requisito, yes(cumple), detalle]),
      }] : []),
      traceSheet(result.trazabilidad),
      ...stepValuesSheets(result.trazabilidad),
      ...warningSheets(result.advertencias),
      ...criteriaSheets(
        [criterion ? criteria[criterion] : 'Principal', result],
        [comparison ? criteria[comparison.criterion] : 'Alternativa', comparison?.result],
      ),
      ...sheets,
    ],
  }
}

/** Cómo sale el haber de cada mes con la movilidad de un régimen especial (T-124), tal como lo informa la API. */
function regimeSheets(
  months: { periodo: string; haber: string; regimen_especial?: components['schemas']['MesRegimenEspecial'] }[],
): ReportSheet[] {
  const rows = months.flatMap(({ periodo, haber, regimen_especial: mes }) => mes ? [{ periodo, haber, mes }] : [])
  if (rows.length === 0) return []
  // Magistrados y Servicio Exterior no tienen la deducción del art. 9 ap. 2: sin ella, sus dos columnas no van.
  const deduccion = rows.some(({ mes }) => mes.deduccion !== undefined)
  return [{
    name: 'Régimen especial',
    headers: [
      'Período', 'Remuneración del cargo', 'Haber del régimen', 'Haber general', 'Suplemento',
      ...(deduccion ? ['Deducción del art. 9 ap. 2', 'Haber máximo usado'] : []), 'Haber',
    ],
    widths: [15, 25, 21, 21, 20, ...(deduccion ? [26, 21] : []), 21],
    rows: rows.map(({ periodo, haber, mes }) => [
      periodo, money(mes.remuneracion_cargo), money(mes.haber_regimen), money(mes.haber_general), money(mes.suplemento),
      ...(deduccion
        ? [mes.deduccion === undefined ? '' : money(mes.deduccion), mes.haber_maximo === undefined ? '' : money(mes.haber_maximo)]
        : []),
      money(haber),
    ]),
  }]
}

/** Uno de los dos escenarios puede faltar: antes de abril 1995 solo calcula la sentencia (regla del título, T-46). */
export function movementReport(legal: MovementResult | undefined, judicial: MovementResult | undefined, mock: boolean): WorkbookReport {
  const scenarios = [] as [string, MovementResult][]
  const names = nombresDeEscenarios(judicial)
  if (legal) scenarios.push([names.legal, legal])
  if (judicial) scenarios.push([names.judicial, judicial])
  const [[, base]] = scenarios

  return {
    filename: `iusia-movilidad-${base.periodo_final}.xlsx`,
    sheets: [
      summary('Movilidad previsional', base.version_datos, [
        ['Período base', base.periodo_base],
        ['Haber de partida', money(base.haber_base)],
        ['Período final', base.periodo_final],
        ...scenarios.flatMap(([name, result]): Cell[][] => [
          [name, money(result.haber_final)],
          [`Variación acumulada · ${name}`, percentage(result.variacion_acumulada)],
        ]),
      ], mock),
      {
        name: 'Detalle mensual',
        headers: ['Escenario', 'Período', 'Fórmula', 'Movilidad', 'Haber', 'Suplemento 82 % SMVM', 'Bono previsional', 'Zona austral', 'Norma', 'Fuente'],
        widths: [28, 15, 20, 15, 22, 22, 20, 20, 56, 44],
        rows: scenarios.flatMap(([name, result]) => result.meses.map((month) => [
          name, month.periodo, month.formula, percentage(month.movilidad), money(month.haber),
          month.suplemento_smvm ? money(month.suplemento_smvm) : '',
          month.bono_previsional ? money(month.bono_previsional) : '',
          month.bonificacion_zona_austral ? money(month.bonificacion_zona_austral) : '',
          month.norma, month.fuente,
        ])),
      },
      ...regimeSheets(judicial?.meses ?? []),
      ...officialValuesSheets(scenarios.flatMap(([, result]) => result.meses.map(({ periodo, insumos }) => ({ nombre: `Movilidad de ${periodo}`, insumos })))),
      ...criteriaSheets(...scenarios),
    ],
  }
}

type LiquidationMonth = LiquidationResult['meses'][number]

/** Importes de T-46 (#174) que solo van si algún mes los trae, cada uno en su columna después de lo percibido. */
const optionalLiquidationColumns = [
  ['haber_judicial', 'Curva de la sentencia'],
  ['piso_legal', 'Piso legal'],
  ['suplemento', 'Suplemento cobrado'],
  ['descuento_suplemento', 'Suplemento descontado'],
  ['bonificacion_zona_austral', 'Bonificación por zona austral'],
  ['subsidios', 'Subsidios y bonos cobrados'],
  ['descuento_subsidios', 'Subsidios descontados'],
  ['pago_reconocido', 'Pago reconocido descontado'],
] as const satisfies readonly (readonly [keyof LiquidationMonth, string])[]

/** El mes, la base y la pérdida de una quita del haber máximo (T-197). Sin quita no agrega filas al resumen. */
function quitaRows(titulo: string, quita?: LiquidationResult['tope']['maxima']) {
  if (!quita) return []
  return [
    [`${titulo} · mes`, quita.periodo],
    [`${titulo} · haber antes del tope`, money(quita.base)],
    [`${titulo} · haber máximo`, money(quita.limite)],
    [`${titulo} · pérdida`, money(quita.perdida)],
    ...(quita.porcentaje ? [[`${titulo} · quita`, percentage(quita.porcentaje)]] : []),
  ]
}

function liquidationMonths(months: LiquidationMonth[], serieCobros?: ResumenSerieCobros): ReportSheet {
  const optional = optionalLiquidationColumns.filter(([key]) => months.some((month) => month[key] !== undefined))
  // T-73: el aporte al INSSJP va después del total, solo si se pidió descontarlo.
  const aporte = months.some((month) => month.aporte_inssjp !== undefined)
  const conOrigen = Boolean(serieCobros)
  // T-197: lo que el haber máximo le saca a cada mes, solo si algún mes lo pasa.
  const conQuita = months.some((month) => month.quita_tope !== undefined)
  return {
    name: 'Detalle mensual',
    headers: [
      'Período', 'Percibido', ...(conOrigen ? ['Origen del cobro'] : []), ...optional.map(([, header]) => header),
      ...(conQuita ? ['Haber antes del tope', 'Haber máximo', 'Pérdida por el tope', 'Quita'] : []), 'Reajustado', 'Diferencia', 'Coeficiente de interés',
      'Intereses', 'Total', ...(aporte ? ['Aporte al INSSJP'] : []), 'Prescripto', 'Tope aplicado',
    ],
    widths: [15, 21, ...(conOrigen ? [28] : []), ...optional.map(() => 24), ...(conQuita ? [22, 20, 21, 12] : []), 21, 20, 23, 20, 22, ...(aporte ? [20] : []), 15, 17],
    rows: months.map((month) => {
      const origen = serieCobros?.porPeriodo[month.periodo]
      const textoOrigen = origen
        ? (origen.detalle && origen.detalle !== origen.etiqueta ? `${origen.etiqueta} · ${origen.detalle}` : origen.etiqueta)
        : 'Sin origen registrado'
      return [
        month.periodo, money(month.haber_cobrado), ...(conOrigen ? [textoOrigen] : []),
        ...optional.map(([key]) => month[key] === undefined ? '' : money(month[key])),
        ...(conQuita
          ? month.quita_tope
            ? [money(month.quita_tope.base), money(month.quita_tope.limite), money(month.quita_tope.perdida), month.quita_tope.porcentaje ? percentage(month.quita_tope.porcentaje) : '']
            : ['', '', '', '']
          : []),
        money(month.haber_reajustado), money(month.diferencia),
        decimalCell(month.coeficiente_interes), money(month.interes), money(month.total),
        ...(aporte ? [month.aporte_inssjp === undefined ? '' : money(month.aporte_inssjp)] : []),
        yes(month.prescripto), yes(month.tope_aplicado),
      ]
    }),
  }
}

/** La imputación de cada pago a cuenta (T-73), tal como la informa la API. */
function paymentsOnAccountSheet(imputacion: NonNullable<LiquidationResult['imputacion_pagos']>): ReportSheet {
  return {
    name: 'Pagos a cuenta',
    headers: ['Fecha', 'Concepto', 'Pago', 'Intereses a la fecha', 'A intereses', 'A capital', 'Excedente', 'Capital pendiente', 'Intereses pendientes'],
    widths: [13, 32, 18, 21, 18, 18, 16, 21, 21],
    rows: [
      ...imputacion.pagos.map((pago) => [
        pago.fecha, pago.concepto ?? '', money(pago.monto), money(pago.intereses_a_la_fecha), money(pago.a_intereses),
        money(pago.a_capital), pago.excedente ? money(pago.excedente) : '', money(pago.capital_pendiente),
        money(pago.intereses_pendientes),
      ]),
      ['Al liquidar', 'Saldo a cobrar', money(imputacion.saldo), money(imputacion.intereses_devengados), '', '',
        imputacion.excedente ? money(imputacion.excedente) : '', money(imputacion.capital_pendiente),
        money(imputacion.intereses_pendientes)],
    ],
  }
}

export function liquidationReport(
  result: LiquidationResult,
  mock: boolean,
  serieCobros?: ResumenSerieCobros,
): WorkbookReport {
  return {
    filename: 'iusia-liquidacion.xlsx',
    sheets: [
      summary('Liquidación de sentencia', result.version_datos, [
        ['Capital', money(result.totales.capital)],
        ['Intereses', money(result.totales.intereses)],
        ['Total de liquidación', money(result.totales.total)],
        ...(result.totales.bonificacion_zona_austral
          ? [['Bonificación por zona austral (dentro del capital)', money(result.totales.bonificacion_zona_austral)]]
          : []),
        ...(result.totales.pagos_a_cuenta ? [['Pagos a cuenta', money(result.totales.pagos_a_cuenta)]] : []),
        ...(result.totales.saldo ? [['Saldo a cobrar', money(result.totales.saldo)]] : []),
        ...(result.totales.aporte_inssjp ? [['Aporte al INSSJP', money(result.totales.aporte_inssjp)]] : []),
        ...(result.totales.neto ? [['Neto a cobrar', money(result.totales.neto)]] : []),
        ...(serieCobros
          ? [['Origen de la serie de cobros', `${serieCobros.etiqueta} (${serieCobros.descripcion})`]]
          : []),
        ...(serieCobros && serieCobros.huecos.length > 0
          ? [['Períodos faltantes en cobros', serieCobros.huecos.join(' · ')]]
          : []),
        ['Primer período vigente', result.prescripcion.periodo_desde],
        ['Criterio de prescripción', result.prescripcion.criterio],
        ['Tope aplicado', yes(result.tope.aplicado)],
        ['Quita máxima', percentage(result.tope.quita_maxima)],
        ['La quita alcanza el umbral', yes(result.tope.supera_umbral)],
        ...quitaRows('Mayor quita', result.tope.maxima),
        ...quitaRows('Último mes', result.tope.maxima && result.tope.ultima),
        ...(result.tope.maxima
          ? [
              ['Meses con quita', result.tope.meses_con_quita ?? ''],
              ['Meses que llegan al 15 %', result.tope.meses_sobre_umbral ?? ''],
            ]
          : []),
      ], mock),
      liquidationMonths(result.meses, serieCobros),
      ...regimeSheets(result.meses.map((month) => ({ ...month, haber: month.haber_reajustado }))),
      ...(result.imputacion_pagos ? [paymentsOnAccountSheet(result.imputacion_pagos)] : []),
      traceSheet(result.trazabilidad),
      ...stepValuesSheets(result.trazabilidad),
      ...warningSheets(result.advertencias),
      ...criteriaSheets(['Liquidación', result]),
    ],
  }
}

const situaciones = { aplicado: 'Aplicado', sin_efecto: 'Sin efecto', invalidado: 'Invalidado', no_rige: 'No rige' } as const

/** Los escenarios comparados (E3-07): cada importe, tal como lo informa la API. */
export function comparisonReport(result: ComparisonResult, mock: boolean, serieCobros?: ResumenSerieCobros): WorkbookReport {
  const disponibles = result.escenarios.filter(({ disponible }) => disponible)
  const topes = disponibles.flatMap(({ nombre, topes_del_haber }) => (topes_del_haber ?? []).map((tope) => [
    nombre, topeLabels[tope.tope].nombre, situaciones[tope.situacion],
    ...[tope.base, tope.limite, tope.perdida].map((monto) => (monto ? money(monto) : '')),
    tope.porcentaje ? percentage(tope.porcentaje) : '', tope.efecto_en_haber ? money(tope.efecto_en_haber) : '', tope.motivo ?? '',
  ]))
  const opcional = (monto?: string) => (monto ? money(monto) : '')
  const { bono } = result
  const conBono = disponibles.filter((escenario) => bono && escenario.bono)
  return {
    filename: `iusia-escenarios-${result.periodo_hasta}.xlsx`,
    sheets: [
      summary('Comparación de escenarios', result.version_datos, [
        ['Período de alta', result.periodo_alta],
        ['Último mes comparado', result.periodo_hasta],
        ['Reclamo administrativo', formatIsoDate(result.fecha_reclamo)],
        ['Fecha de liquidación', formatIsoDate(result.fecha_liquidacion)],
        ['Lo que pagó ANSES en el último mes', money(result.cobrado_final)],
        ['Origen de lo cobrado', result.cobrado === 'estimado'
          ? `Estimado con «${result.escenarios[0]?.nombre ?? 'Cálculo legal'}»`
          : serieCobros ? `${serieCobros.etiqueta} (${serieCobros.descripcion})` : 'Informado'],
        ['Escenario de mayor retroactivo', result.mayor_total ?? 'Ninguno'],
        ['Alcance', 'El mayor importe no es una recomendación profesional.'],
      ], mock),
      {
        name: 'Escenarios',
        headers: ['Escenario', 'Qué cambia', 'Haber inicial', `Haber en ${result.periodo_hasta}`, 'Diferencia por mes', 'Diferencia', 'Capital', 'Intereses',
          'Retroactivo', 'Mayor quita del tope', 'Mes de la mayor quita', 'Pérdida ese mes', 'Observación'],
        widths: [38, 70, 18, 20, 20, 13, 20, 20, 20, 20, 22, 18, 60],
        rows: [
          ...result.escenarios.map((e) => [
            e.nombre, e.descripcion,
            ...[e.haber_inicial, e.haber_final, e.diferencia_mensual].map((monto) => (monto ? money(monto) : '')),
            e.diferencia_porcentual ? percentage(e.diferencia_porcentual) : '',
            ...[e.totales?.capital, e.totales?.intereses, e.totales?.total].map((monto) => (monto ? money(monto) : '')),
            e.tope ? percentage(e.tope.quita_maxima) : '', e.tope?.maxima?.periodo ?? '', e.tope?.maxima ? money(e.tope.maxima.perdida) : '',
            e.disponible ? (e.tope?.maxima && !e.tope.aplicado ? 'La sentencia invalida el tope: la quita no se descuenta' : '') : `No se pudo calcular. ${e.motivo ?? ''}`,
          ]),
          ...result.no_aplican.map(({ nombre, motivo }) => [nombre, '', '', '', '', '', '', '', '', '', '', '', `No se compara. ${motivo}`]),
        ],
      },
      ...(topes.length > 0 ? [{
        name: 'Topes del haber', headers: ['Escenario', 'Tope', 'Situación', 'Sin el tope', 'Con el tope', 'Pérdida', 'Quita', 'Baja el haber en', 'Motivo'],
        widths: [38, 32, 14, 18, 18, 18, 12, 18, 90], rows: topes,
      }] : []),
      ...(bono && conBono.length > 0 ? [{
        name: 'Bono',
        headers: ['Escenario', 'Bono de los meses reclamados', 'Cambio del bono', `Se cobra en ${result.periodo_hasta}, con el bono`, 'Cambio en lo que se cobra', 'Cambio del haber', 'Observación'],
        widths: [38, 22, 20, 24, 22, 20, 70],
        rows: [
          ['Lo que pagó ANSES', money(bono.total), '', opcional(bono.total_mensual), '', '', 'El que corresponde por decreto con ese haber. No entra en la diferencia ni en el retroactivo.'],
          ...conBono.map(({ nombre, diferencia_mensual, bono: propio }) => [
            nombre, money(propio!.total), money(propio!.diferencia), opcional(propio!.total_mensual), opcional(propio!.diferencia_total_mensual), opcional(diferencia_mensual), '',
          ]),
        ],
      }, {
        name: 'Bono por mes', headers: ['Parte', 'Mes', 'Haber considerado', 'Bono', 'Cambio del bono', 'Máximo del decreto', 'No hay bono desde', 'Cuenta', 'Norma', 'Fuente'],
        widths: [38, 11, 20, 18, 18, 18, 18, 90, 40, 60],
        rows: [
          ...bono.meses.map(({ periodo, limite, bono: mes }) => [
            'Lo que pagó ANSES', periodo, money(mes.haber_considerado!), money(mes.monto), '', money(mes.maximo), money(limite), mes.formula, mes.norma, mes.fuente_url,
          ]),
          ...conBono.flatMap(({ nombre, bono: propio }) => propio!.meses.map((mes) => {
            const decreto = bono.meses.find(({ periodo }) => periodo === mes.periodo)
            return [nombre, mes.periodo, money(mes.haber_considerado), money(mes.monto), money(mes.diferencia), opcional(decreto?.bono.maximo), opcional(decreto?.limite), mes.formula, decreto?.bono.norma ?? '', decreto?.bono.fuente_url ?? '']
          })),
        ],
      }] : []),
      {
        ...traceSheet([]), headers: ['Escenario', ...traceSheet([]).headers], widths: [38, ...traceSheet([]).widths],
        rows: [
          ...disponibles.flatMap(({ nombre, trazabilidad }) => traceSheet(trazabilidad ?? []).rows.map((row) => [nombre, ...row])),
          ...traceSheet(result.trazabilidad).rows.map((row) => ['Lo que pagó ANSES', ...row]),
        ],
      },
      ...warningSheets(result.advertencias),
      ...criteriaSheets(...(escenariosDelComparativo(result) ?? [['Comparación', result] satisfies Escenario])),
    ],
  }
}

/** Calculadora de intereses (T-79): cada importe con su coeficiente, tal como lo informa la API. */
export function interestReport(result: InterestResult, mock: boolean): WorkbookReport {
  return {
    filename: 'iusia-intereses.xlsx',
    sheets: [
      summary('Calculadora de intereses', result.version_datos, [
        ['Tasa', `${tasasInteres[result.tasa].label} (${tasasInteres[result.tasa].norma})`],
        ['Fecha de liquidación', formatIsoDate(result.fecha_liquidacion)],
        ['Capital', money(result.totales.capital)],
        ['Intereses', money(result.totales.intereses)],
        ['Total', money(result.totales.total)],
      ], mock),
      {
        name: 'Importes',
        headers: ['Fecha', 'Concepto', 'Importe', 'Coeficiente', 'Intereses', 'Total'],
        widths: [13, 36, 18, 15, 18, 18],
        rows: [
          ...result.importes.map((importe) => [
            importe.fecha, importe.concepto ?? '', money(importe.monto), decimalCell(importe.coeficiente),
            money(importe.interes), money(importe.total),
          ]),
          ['Totales', '', money(result.totales.capital), '', money(result.totales.intereses), money(result.totales.total)],
        ],
      },
      traceSheet(result.trazabilidad),
      ...stepValuesSheets(result.trazabilidad),
      ...warningSheets(result.advertencias),
      ...criteriaSheets(['Intereses', result]),
    ],
  }
}

/** Conversor de monedas (T-236): cada importe en su moneda, su valor exacto y al centavo. */
export function currencyReport(result: CurrencyResult, mock: boolean): WorkbookReport {
  return {
    filename: 'iusia-monedas.xlsx',
    sheets: [
      summary('Conversor de monedas anteriores', result.version_datos, [
        ['Total en pesos', money(result.totales.convertido)],
        ['Valor exacto', decimalCell(result.totales.convertido_exacto)],
      ], mock),
      {
        name: 'Importes',
        headers: ['Mes', 'Concepto', 'Importe', 'Moneda', 'Unidades por peso', 'Valor exacto en pesos', 'En pesos'],
        widths: [12, 36, 20, 24, 22, 26, 18],
        rows: [
          ...result.importes.map((importe) => [
            importe.periodo ?? '', importe.concepto ?? '', decimalCell(importe.monto), currencies[importe.moneda].name,
            decimalCell(importe.unidades_por_peso), decimalCell(importe.convertido_exacto), money(importe.convertido),
          ]),
          ['Total', '', '', '', '', decimalCell(result.totales.convertido_exacto), money(result.totales.convertido)],
        ],
      },
      traceSheet(result.trazabilidad),
      ...stepValuesSheets(result.trazabilidad),
      ...warningSheets(result.advertencias),
      ...criteriaSheets(['Monedas anteriores', result]),
    ],
  }
}

/** Actualizador de importes (T-79): cada importe con el valor de la serie y su coeficiente. */
export function updateReport(result: UpdateResult, mock: boolean): WorkbookReport {
  return {
    filename: 'iusia-actualizacion.xlsx',
    sheets: [
      summary('Actualizador de importes', result.version_datos, [
        ['Serie', result.descripcion],
        ['Unidad', result.unidad],
        ['Período de destino', result.periodo_destino],
        ['Valor de destino', decimalCell(result.valor_destino)],
        ['Total original', money(result.totales.original)],
        ['Total actualizado', money(result.totales.actualizado)],
      ], mock),
      {
        name: 'Importes',
        headers: ['Período', 'Concepto', 'Importe', 'Valor de la serie', 'Coeficiente', 'Variación', 'Actualizado'],
        widths: [12, 36, 18, 18, 15, 14, 18],
        rows: [
          ...result.importes.map((importe) => [
            importe.periodo, importe.concepto ?? '', money(importe.monto), decimalCell(importe.valor_origen),
            decimalCell(importe.coeficiente), percentage(importe.variacion), money(importe.actualizado),
          ]),
          ['Totales', '', money(result.totales.original), '', '', '', money(result.totales.actualizado)],
        ],
      },
      traceSheet(result.trazabilidad),
      ...stepValuesSheets(result.trazabilidad),
      ...warningSheets(result.advertencias),
      ...criteriaSheets(['Actualización', result]),
    ],
  }
}
