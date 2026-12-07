import type { components } from '../../api/schema'
import type { CourtInterval } from '../../lib/courtIntervals'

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
}

export const borradorVacio: ComparativoBorrador = { fecha_reclamo: '', fecha_liquidacion: '', cobrado: 'estimado' }

const FECHA = /^\d{4}-\d{2}-\d{2}$/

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
 * lo cobrado de Liquidación. Sin escenarios: la API propone los que aplican al caso (T-70).
 */
export function armarSolicitud(
  caso: HaberInicialSolicitud,
  borrador: ComparativoBorrador,
  cobrado: { periodo: string; monto: string }[] = [],
): ComparativoSolicitud {
  return {
    haber_inicial: caso,
    ...(borrador.fecha_reclamo ? { fecha_reclamo: borrador.fecha_reclamo } : {}),
    ...(borrador.fecha_liquidacion ? { fecha_liquidacion: borrador.fecha_liquidacion } : {}),
    ...(borrador.cobrado === 'liquidacion' && cobrado.length > 0
      ? { cobrado: cobrado.map(({ periodo, monto }) => ({ periodo, monto })) }
      : {}),
  }
}

/** Lo que Liquidación recibe del escenario elegido (DESIGN.md §3.6): la API ya calculó cada valor. */
export type PaseALiquidacion = {
  haber_inicial_judicial: string
  periodo_alta: string
  tramos_sentencia: CourtInterval[]
  tope_declarado_inconstitucional: boolean
  fecha_reclamo: string
  fecha_liquidacion: string
}

export function paseALiquidacion(resultado: ComparativoResultado, escenario: EscenarioComparado): PaseALiquidacion | undefined {
  if (!escenario.disponible || !escenario.haber_inicial) return undefined
  return {
    haber_inicial_judicial: escenario.haber_inicial,
    periodo_alta: resultado.periodo_alta,
    tramos_sentencia: escenario.tramos_sentencia as CourtInterval[],
    tope_declarado_inconstitucional: !escenario.tope_haber_maximo,
    fecha_reclamo: resultado.fecha_reclamo,
    fecha_liquidacion: resultado.fecha_liquidacion,
  }
}
