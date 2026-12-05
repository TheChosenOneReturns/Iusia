import type { components } from '../../api/schema'

/** Garantías del mes de alta: las informan el haber inicial (T-24), el retiro y la pensión (T-44). Todas opcionales. */
export type MonthlyGuarantees = {
  suplemento_smvm?: components['schemas']['SuplementoSmvm']
  bono_previsional?: components['schemas']['BonoPrevisional']
  total_mensual?: string
}

/** ¿La respuesta trae algo del cobro del mes, además del haber? */
export function hasMonthlyPayment({ suplemento_smvm, bono_previsional, total_mensual }: MonthlyGuarantees) {
  return Boolean(suplemento_smvm || bono_previsional || total_mensual !== undefined)
}
