import type { components } from '../../api/schema'
import type { CourtInterval } from '../../lib/courtIntervals'
import type { SpecialRegime } from '../caso/specialRegime'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import type { LiquidationDraft } from '../liquidacion/liquidationDraft'
import { regimenDelEscenario, type RegimenMovilDraft, type RemuneracionCargo } from '../movilidad/regimenMovil'

export type ComparativoSolicitud = components['schemas']['ComparativoSolicitud']
export type ComparativoResultado = components['schemas']['ComparativoResultado']
export type EscenarioComparado = components['schemas']['EscenarioComparado']
export type HaberInicialSolicitud = components['schemas']['HaberInicialSolicitud']

/** Lo que pagó ANSES: estimado por la API con el cálculo legal, o los haberes cargados en Liquidación. */
export type FuenteCobrado = 'estimado' | 'liquidacion'

export type ComparativoBorrador = {
  fecha_reclamo: string
  fecha_liquidacion: string
  cobrado: FuenteCobrado
  /** La persona ya eligió algo acá: desde ese momento no se completa con lo de Liquidación. */
  propio?: boolean
}

export const borradorVacio: ComparativoBorrador = { fecha_reclamo: '', fecha_liquidacion: '', cobrado: 'estimado' }

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Lo que se ve en el formulario: mientras nadie eligió nada acá, las fechas y lo cobrado que el caso ya tiene en
 * Liquidación (E1-09). Estimar lo cobrado con los recibos cargados al lado daba otro retroactivo para el mismo caso.
 */
export function borradorConLiquidacion(
  borrador: ComparativoBorrador,
  liquidacion: Pick<LiquidationDraft, 'fecha_reclamo' | 'fecha_liquidacion'> | undefined,
  haberes: { validos: unknown[]; invalidos: number },
): ComparativoBorrador {
  if (borrador.propio || borrador.fecha_reclamo || borrador.fecha_liquidacion || borrador.cobrado === 'liquidacion') return borrador
  return {
    fecha_reclamo: liquidacion?.fecha_reclamo ?? '',
    fecha_liquidacion: liquidacion?.fecha_liquidacion ?? '',
    cobrado: haberes.validos.length > 0 && haberes.invalidos === 0 ? 'liquidacion' : 'estimado',
  }
}

export function validarBorrador(borrador: ComparativoBorrador): Record<string, string> {
  const errores: Record<string, string> = {}
  if (borrador.fecha_reclamo && !FECHA.test(borrador.fecha_reclamo)) errores.fecha_reclamo = 'Ingresá una fecha válida o dejala vacía.'
  if (borrador.fecha_liquidacion && !FECHA.test(borrador.fecha_liquidacion)) errores.fecha_liquidacion = 'Ingresá una fecha válida o dejala vacía.'
  if (!errores.fecha_reclamo && !errores.fecha_liquidacion && borrador.fecha_reclamo && borrador.fecha_liquidacion
    && borrador.fecha_reclamo > borrador.fecha_liquidacion) {
    errores.fecha_reclamo = 'El reclamo no puede ser posterior a la liquidación.'
  }
  return errores
}

/**
 * La solicitud del comparativo: el caso tal como se calculó el haber, las fechas que se cargaron y, si se eligió,
 * lo cobrado de Liquidación. Sin escenarios: la API propone los que aplican al caso (T-70). Con la serie del cargo de un
 * régimen especial, suma el de su movilidad propia (T-124).
 */
export function armarSolicitud(
  caso: HaberInicialSolicitud,
  borrador: ComparativoBorrador,
  cobrado: { periodo: string; monto: string }[] = [],
  remuneraciones_cargo: RemuneracionCargo[] = [],
): ComparativoSolicitud {
  return {
    haber_inicial: caso,
    ...(borrador.fecha_reclamo ? { fecha_reclamo: borrador.fecha_reclamo } : {}),
    ...(borrador.fecha_liquidacion ? { fecha_liquidacion: borrador.fecha_liquidacion } : {}),
    ...(borrador.cobrado === 'liquidacion' && cobrado.length > 0
      ? { cobrado: cobrado.map(({ periodo, monto }) => ({ periodo, monto })) }
      : {}),
    ...(remuneraciones_cargo.length > 0 ? { remuneraciones_cargo } : {}),
  }
}

/**
 * El régimen especial del caso que se puede mover con el cargo: la simultaneidad de la Ley 26.508 no tiene regla, y con
 * la prorrata tempore del magistrado (T-181) rige la movilidad general. La prorrata la dice el haber ya calculado.
 */
export function regimenDelCaso(caso: HaberInicialSolicitud | undefined, resultado?: Pick<components['schemas']['HaberInicialResultado'], 'regimen_especial'>): {
  regimen?: SpecialRegime; simultaneidad: boolean; prorrata: boolean
} {
  const simultaneidad = Boolean(caso?.regimen_especial?.simultaneidad)
  const prorrata = resultado?.regimen_especial?.metodo === 'prorrata_tempore'
  const seMueve = !simultaneidad && !prorrata
  return { regimen: caso?.regimen && caso.regimen !== 'general' && seMueve ? caso.regimen : undefined, simultaneidad, prorrata }
}

/** Lo que Liquidación recibe del escenario elegido (DESIGN.md §3.6): la API ya calculó cada valor. */
export type PaseALiquidacion = {
  haber_inicial_judicial: string
  periodo_alta: string
  tramos_sentencia: CourtInterval[]
  tope_declarado_inconstitucional: boolean
  fecha_reclamo: string
  fecha_liquidacion: string
  /** Solo en el escenario con la movilidad del régimen especial (T-126). */
  regimen_especial?: RegimenMovilDraft
}

export function paseALiquidacion(
  resultado: ComparativoResultado,
  escenario: EscenarioComparado,
  { regimen, calculo }: { regimen?: SpecialRegime; calculo?: InitialCalculation } = {},
): PaseALiquidacion | undefined {
  if (!escenario.disponible || !escenario.haber_inicial) return undefined
  return {
    haber_inicial_judicial: escenario.haber_inicial,
    periodo_alta: resultado.periodo_alta,
    tramos_sentencia: escenario.tramos_sentencia as CourtInterval[],
    tope_declarado_inconstitucional: !escenario.tope_haber_maximo,
    fecha_reclamo: resultado.fecha_reclamo,
    fecha_liquidacion: resultado.fecha_liquidacion,
    ...(escenario.movilidad_regimen_especial && regimen
      ? { regimen_especial: regimenDelEscenario(calculo, regimen, escenario.haber_inicial) }
      : {}),
  }
}
