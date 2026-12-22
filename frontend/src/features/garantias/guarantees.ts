import type { components } from '../../api/schema'

/** Garantías del mes de alta: las informan el haber inicial (T-24), el retiro y la pensión (T-44). Todas opcionales. */
export type MonthlyGuarantees = {
  suplemento_smvm?: components['schemas']['SuplementoSmvm']
  bono_previsional?: components['schemas']['BonoPrevisional']
  /** Ley 19.485 (T-67, T-76): el haber inicial y el retiro, cuando la solicitud informa la zona. */
  bonificacion_zona_austral?: components['schemas']['BonificacionZonaAustral']
  /** Pensión (T-76): suma de las bonificaciones de los beneficiarios que residen en la zona, informada por la API. */
  total_zona_austral?: string
  total_mensual?: string
}

/** «con suplemento y bono», «con suplemento, bono y zona austral»: lo que suma el total del mes. */
/** Qué suma el cobro del mes, según lo que trae la respuesta: la parte de ANSES de una prorrata no trae suplemento ni bono. */
export function monthlyConcepts({ suplemento_smvm, bono_previsional, bonificacion_zona_austral, total_zona_austral }: MonthlyGuarantees) {
  const partes = [
    suplemento_smvm && 'suplemento', bono_previsional && 'bono', (bonificacion_zona_austral || total_zona_austral) && 'zona austral',
  ].filter((parte): parte is string => Boolean(parte))
  if (!partes.length) return 'sin suplemento ni bono'
  return 'con ' + (partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`)
}

/** ¿La respuesta trae algo del cobro del mes, además del haber? */
export function hasMonthlyPayment({ suplemento_smvm, bono_previsional, bonificacion_zona_austral, total_mensual }: MonthlyGuarantees) {
  return Boolean(suplemento_smvm || bono_previsional || bonificacion_zona_austral || total_mensual !== undefined)
}
