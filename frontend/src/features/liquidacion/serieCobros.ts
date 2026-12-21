import { contractMoney } from '../../lib/contractFields'
import { formatPeriodo } from '../../lib/format'
import { PASO_ADICIONAL } from '../intereses/adicionalTitulo'
import { paymentSchema, type LiquidationDraft, type LiquidationResult, type PaymentRow } from './liquidationDraft'
import { huecosDeCobros, textoProcedencia, type ProcedenciaCobro } from './procedenciaCobros'

export type TipoOrigenCobro = 'confirmado' | 'informado' | 'estimado' | 'sin_origen'
export type EstadoSerieCobros = 'vacia' | 'documentada' | 'informada' | 'estimada' | 'mixta' | 'incompleta'

export interface OrigenPeriodoCobro {
  tipo: TipoOrigenCobro
  etiqueta: string
  detalle: string
  versionDatos?: string
}

export interface ResumenSerieCobros {
  estado: EstadoSerieCobros
  etiqueta: string
  etiquetaCorta: string
  tono: 'positive' | 'prescribed' | 'warning'
  descripcion: string
  esIntegramenteDocumentada: boolean
  confirmados: number
  informados: number
  estimados: number
  invalidos: number
  duplicados: string[]
  huecos: string[]
  sinCoincidencia: number
  totalValidos: number
  porPeriodo: Record<string, OrigenPeriodoCobro>
}

export type CondicionCeroMes = 'cobrado_superior' | 'absorbido' | 'sin_diferencia'

export interface ConceptosLiquidacion {
  pasoAguinaldo?: LiquidationResult['trazabilidad'][number]
  pasoSuplemento?: LiquidationResult['trazabilidad'][number]
  pasoSubsidios?: LiquidationResult['trazabilidad'][number]
  pasoPagosReconocidos?: LiquidationResult['trazabilidad'][number]
  pasoAdicional?: LiquidationResult['trazabilidad'][number]
  mesesCobradoSuperior: number
  mesesAbsorbidos: number
  mesesSinDiferencia: number
  mesesConSuplemento: number
  mesesConSubsidios: number
  mesesConSubsidiosDescontados: number
  mesesConPagoReconocido: number
  mesesSemestreSac: number
  imputacionPagos?: LiquidationResult['imputacion_pagos']
  totalPagosACuenta?: string
  totalAporteInssjp?: string
  totalNeto?: string
}

const haberOrdinario = paymentSchema.pick({ periodo: true, monto: true })
const tieneDigitoNoCero = (valor?: string) => Boolean(valor && /[1-9]/.test(valor))
const normalizarMonto = (valor: string) => {
  const leido = contractMoney.safeParse(valor)
  return leido.success ? leido.data : undefined
}

function origenDesdeProcedencia(procedencia?: ProcedenciaCobro): OrigenPeriodoCobro {
  const detalle = textoProcedencia(procedencia)
  const versionDatos = procedencia?.version === 1 ? procedencia.versionDatos : undefined
  if (procedencia?.version === 1 && !procedencia.editado) {
    if (procedencia.fuente === 'recibo') {
      return { tipo: 'confirmado', etiqueta: 'Recibo confirmado', detalle, versionDatos }
    }
    if (procedencia.fuente === 'movilidad') {
      return { tipo: 'estimado', etiqueta: 'Estimación por movilidad', detalle, versionDatos }
    }
    if (procedencia.fuente === 'planilla') {
      return { tipo: 'informado', etiqueta: 'Planilla informada', detalle, versionDatos }
    }
    if (procedencia.fuente === 'recibo_manual') {
      return { tipo: 'informado', etiqueta: 'Recibo cargado a mano', detalle, versionDatos }
    }
  }
  if (procedencia?.version === 1 && procedencia.editado) {
    return { tipo: 'informado', etiqueta: 'Edición manual', detalle, versionDatos }
  }
  return { tipo: 'informado', etiqueta: 'Cobro informado', detalle, versionDatos }
}

function describirConteos(confirmados: number, informados: number, estimados: number): string {
  const partes: string[] = []
  if (confirmados > 0) partes.push(`${confirmados} ${confirmados === 1 ? 'recibo confirmado' : 'recibos confirmados'}`)
  if (informados > 0) partes.push(`${informados} ${informados === 1 ? 'informado' : 'informados'}`)
  if (estimados > 0) partes.push(`${estimados} ${estimados === 1 ? 'estimado por movilidad' : 'estimados por movilidad'}`)
  return partes.join(', ')
}

/**
 * Clasifica la procedencia y completitud de una serie de cobros, tanto en borrador como alineada contra
 * los períodos y montos efectivamente liquidados o comparados por la API. No realiza cálculos financieros.
 */
export function clasificarSerieCobros(
  rows: readonly PaymentRow[],
  opciones: {
    soloHaber?: boolean
    registrar?: LiquidationDraft['registrar']
    periodosResultado?: readonly { periodo: string; haber_cobrado: string }[]
  } = {},
): ResumenSerieCobros {
  const { soloHaber = false, registrar, periodosResultado } = opciones
  const validos: { periodo: string; monto: string; origen: OrigenPeriodoCobro }[] = []
  const conteoPorPeriodo = new Map<string, number>()
  const validosPorPeriodo = new Map<string, { monto: string; origen: OrigenPeriodoCobro }>()
  let invalidos = 0

  for (const fila of rows) {
    const leido = soloHaber
      ? haberOrdinario.safeParse(fila)
      : paymentSchema.safeParse({
          periodo: fila.periodo,
          monto: fila.monto,
          suplemento: registrar?.suplemento ? fila.suplemento : undefined,
          subsidios: registrar?.subsidios ? fila.subsidios : undefined,
        })
    if (!leido.success) {
      invalidos += 1
      continue
    }
    const periodo = leido.data.periodo
    const origen = origenDesdeProcedencia(fila.procedencia)
    conteoPorPeriodo.set(periodo, (conteoPorPeriodo.get(periodo) ?? 0) + 1)
    validos.push({ periodo, monto: leido.data.monto, origen })
    validosPorPeriodo.set(periodo, { monto: leido.data.monto, origen })
  }

  const duplicadosIso = [...conteoPorPeriodo.entries()].filter(([, count]) => count > 1).map(([periodo]) => periodo).sort()
  const duplicados = duplicadosIso.map(formatPeriodo)
  const duplicadosSet = new Set(duplicadosIso)

  const huecosBorrador = huecosDeCobros(validos)
  const huecosResultado = periodosResultado ? huecosDeCobros(periodosResultado) : []
  const huecos = [...new Set([...huecosBorrador, ...huecosResultado])]

  const porPeriodo: Record<string, OrigenPeriodoCobro> = {}
  let confirmados = 0
  let informados = 0
  let estimados = 0
  let sinCoincidencia = 0

  if (periodosResultado) {
    for (const item of periodosResultado) {
      const candidato = !duplicadosSet.has(item.periodo) ? validosPorPeriodo.get(item.periodo) : undefined
      const montoApi = normalizarMonto(item.haber_cobrado)
      if (!candidato || !montoApi || candidato.monto !== montoApi) {
        sinCoincidencia += 1
        porPeriodo[item.periodo] = {
          tipo: 'sin_origen',
          etiqueta: 'Sin respaldo coincidente',
          detalle: 'El borrador de cobros cambió o no tiene una fila válida coincidente para este período.',
        }
        continue
      }
      porPeriodo[item.periodo] = candidato.origen
      if (candidato.origen.tipo === 'confirmado') confirmados += 1
      else if (candidato.origen.tipo === 'estimado') estimados += 1
      else informados += 1
    }
  } else {
    for (const item of validos) {
      porPeriodo[item.periodo] = item.origen
      if (item.origen.tipo === 'confirmado') confirmados += 1
      else if (item.origen.tipo === 'estimado') estimados += 1
      else informados += 1
    }
  }

  const totalValidos = validos.length
  const base = {
    confirmados,
    informados,
    estimados,
    invalidos,
    duplicados,
    huecos,
    sinCoincidencia,
    totalValidos,
    porPeriodo,
  }

  if (totalValidos === 0 && invalidos === 0 && (!periodosResultado || periodosResultado.length === 0)) {
    return {
      ...base,
      estado: 'vacia',
      etiqueta: 'Sin cobros cargados',
      etiquetaCorta: 'Sin cobros',
      tono: 'prescribed',
      descripcion: 'Todavía no hay haberes percibidos cargados en el borrador.',
      esIntegramenteDocumentada: false,
    }
  }

  if (huecos.length > 0 || invalidos > 0 || duplicados.length > 0 || sinCoincidencia > 0) {
    const motivos: string[] = []
    if (huecos.length > 0) motivos.push(`períodos faltantes (${huecos.join(' · ')})`)
    if (invalidos > 0) motivos.push(`${invalidos} ${invalidos === 1 ? 'fila pendiente o inválida' : 'filas pendientes o inválidas'}`)
    if (duplicados.length > 0) motivos.push(`períodos duplicados (${duplicados.join(' · ')})`)
    if (sinCoincidencia > 0) motivos.push(`${sinCoincidencia} ${sinCoincidencia === 1 ? 'período sin respaldo coincidente' : 'períodos sin respaldo coincidente'}`)
    const conteo = describirConteos(confirmados, informados, estimados)
    return {
      ...base,
      estado: 'incompleta',
      etiqueta: 'Serie incompleta (no documentada)',
      etiquetaCorta: 'Serie incompleta',
      tono: 'warning',
      descripcion: `Hay ${motivos.join(', ')}${conteo ? ` (${conteo})` : ''}. Un faltante impide presentar la serie como íntegramente documentada.`,
      esIntegramenteDocumentada: false,
    }
  }

  if (estimados > 0 && (confirmados + informados) > 0) {
    return {
      ...base,
      estado: 'mixta',
      etiqueta: 'Serie mixta (cobros e importes estimados)',
      etiquetaCorta: 'Cobros mixtos (con estimación)',
      tono: 'warning',
      descripcion: `Combina ${describirConteos(confirmados, informados, estimados)}. No debe presentarse como una serie íntegramente documentada.`,
      esIntegramenteDocumentada: false,
    }
  }

  if (estimados > 0 && confirmados === 0 && informados === 0) {
    return {
      ...base,
      estado: 'estimada',
      etiqueta: 'Serie estimada por movilidad',
      etiquetaCorta: 'Cobros estimados',
      tono: 'warning',
      descripcion: `${estimados} ${estimados === 1 ? 'período estimado' : 'períodos estimados'} por movilidad legal, sin recibos confirmados.`,
      esIntegramenteDocumentada: false,
    }
  }

  if (confirmados > 0 && informados === 0 && estimados === 0) {
    return {
      ...base,
      estado: 'documentada',
      etiqueta: 'Serie documentada con recibos',
      etiquetaCorta: 'Cobros documentados',
      tono: 'positive',
      descripcion: 'Todos los períodos provienen de recibos confirmados sin ediciones manuales ni huecos.',
      esIntegramenteDocumentada: true,
    }
  }

  return {
    ...base,
    estado: 'informada',
    etiqueta: confirmados > 0 ? 'Serie con recibos y carga informada' : 'Serie informada sin recibos confirmados',
    etiquetaCorta: 'Cobrado informado',
    tono: 'prescribed',
    descripcion: confirmados > 0
      ? `Incluye ${describirConteos(confirmados, informados, estimados)}. No todos los períodos provienen de recibos confirmados.`
      : `${informados} ${informados === 1 ? 'período informado' : 'períodos informados'} mediante planilla o carga manual, sin recibos confirmados.`,
    esIntegramenteDocumentada: false,
  }
}

/**
 * Clasifica visualmente un mes vigente con diferencia $ 0,00 según los importes que devolvió la API.
 * Solo compara orden (cobrado > reajustado) y presencia de descuentos; no calcula montos.
 */
export function condicionCeroMes(month: LiquidationResult['meses'][number]): CondicionCeroMes | undefined {
  if (month.prescripto || tieneDigitoNoCero(month.diferencia)) return undefined
  const cobrado = Number(month.haber_cobrado)
  const reajustado = Number(month.haber_reajustado)
  if (Number.isFinite(cobrado) && Number.isFinite(reajustado) && cobrado > reajustado) {
    return 'cobrado_superior'
  }
  if (
    tieneDigitoNoCero(month.descuento_suplemento)
    || tieneDigitoNoCero(month.descuento_subsidios)
    || tieneDigitoNoCero(month.pago_reconocido)
  ) {
    return 'absorbido'
  }
  return 'sin_diferencia'
}

/** Reúne conteos enteros y pasos verbatim devueltos por la API para el control de conceptos y descuentos. */
export function analizarConceptosLiquidacion(result: LiquidationResult): ConceptosLiquidacion {
  const paso = (nombre: string) => result.trazabilidad.find((item) => item.paso === nombre)
  let mesesCobradoSuperior = 0
  let mesesAbsorbidos = 0
  let mesesSinDiferencia = 0
  let mesesConSuplemento = 0
  let mesesConSubsidios = 0
  let mesesConSubsidiosDescontados = 0
  let mesesConPagoReconocido = 0
  let mesesSemestreSac = 0

  for (const month of result.meses) {
    const condicion = condicionCeroMes(month)
    if (condicion === 'cobrado_superior') mesesCobradoSuperior += 1
    else if (condicion === 'absorbido') mesesAbsorbidos += 1
    else if (condicion === 'sin_diferencia') mesesSinDiferencia += 1
    if (month.suplemento !== undefined || month.descuento_suplemento !== undefined) mesesConSuplemento += 1
    if (month.subsidios !== undefined || month.descuento_subsidios !== undefined) mesesConSubsidios += 1
    if (tieneDigitoNoCero(month.descuento_subsidios)) mesesConSubsidiosDescontados += 1
    if (month.pago_reconocido !== undefined) mesesConPagoReconocido += 1
    if (!month.prescripto && (month.periodo.endsWith('-06') || month.periodo.endsWith('-12'))) {
      mesesSemestreSac += 1
    }
  }

  return {
    pasoAguinaldo: paso('Diferencias de aguinaldo'),
    pasoSuplemento: paso('Suplemento del art. 125 bis cobrado'),
    pasoSubsidios: paso('Subsidios y bonos cobrados'),
    pasoPagosReconocidos: paso('Pagos ya reconocidos'),
    pasoAdicional: paso(PASO_ADICIONAL),
    mesesCobradoSuperior,
    mesesAbsorbidos,
    mesesSinDiferencia,
    mesesConSuplemento,
    mesesConSubsidios,
    mesesConSubsidiosDescontados,
    mesesConPagoReconocido,
    mesesSemestreSac,
    imputacionPagos: result.imputacion_pagos,
    totalPagosACuenta: result.totales.pagos_a_cuenta,
    totalAporteInssjp: result.totales.aporte_inssjp,
    totalNeto: result.totales.neto,
  }
}

/**
 * Advertencias no bloqueantes para detectar posibles superposiciones de descuentos en el mismo mes.
 * No valida criterios jurídicos ni modifica los importes enviados al motor.
 */
export function advertenciasDuplicacionDescuentos(draft: LiquidationDraft): string[] {
  const avisos: string[] = []
  const reconocidos = new Set(
    (draft.pagos_reconocidos ?? [])
      .map((item) => item.periodo)
      .filter((periodo) => /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)),
  )
  if (reconocidos.size === 0) return avisos

  const pagosACuentaMeses = new Set(
    (draft.pagos_a_cuenta ?? [])
      .map((item) => item.fecha.slice(0, 7))
      .filter((periodo) => /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)),
  )
  const solapePagos = [...reconocidos].filter((periodo) => pagosACuentaMeses.has(periodo)).sort()
  if (solapePagos.length > 0) {
    avisos.push(
      `En ${solapePagos.map(formatPeriodo).join(', ')} hay un pago reconocido y un pago a cuenta en el mismo mes. Verificá que no se trate del mismo pago cargado dos veces.`,
    )
  }

  if (draft.registrar?.subsidios && draft.fallo_abarca_subsidios) {
    const solapeSubsidios = [...new Set(
      draft.cobrado
        .filter((row) => reconocidos.has(row.periodo) && tieneDigitoNoCero(row.subsidios))
        .map((row) => row.periodo),
    )].sort()
    if (solapeSubsidios.length > 0) {
      avisos.push(
        `En ${solapeSubsidios.map(formatPeriodo).join(', ')} el fallo computa subsidios/bonos como pago a cuenta y además hay un pago reconocido. Verificá que no se descuente dos veces el mismo refuerzo.`,
      )
    }
  }

  if (draft.registrar?.suplemento) {
    const solapeSuplemento = [...new Set(
      draft.cobrado
        .filter((row) => reconocidos.has(row.periodo) && tieneDigitoNoCero(row.suplemento))
        .map((row) => row.periodo),
    )].sort()
    if (solapeSuplemento.length > 0) {
      avisos.push(
        `En ${solapeSuplemento.map(formatPeriodo).join(', ')} se descuenta el suplemento del art. 125 bis y además hay un pago reconocido. Verificá que no incluya el mismo suplemento dos veces.`,
      )
    }
  }

  return avisos
}
