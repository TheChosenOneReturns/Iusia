import type { ServiceInput } from './caseDraft'
import { differentialLabels, type DifferentialRegime } from './differentialRegime'
import { regimeLabels, type SpecialRegime } from './specialRegime'

/** La clase de un servicio: común, de un régimen diferencial o de uno especial (contrato T-169). Nunca dos a la vez. */
export type ServiceClass = '' | DifferentialRegime | SpecialRegime

const { general: _general, ...specialLabels } = regimeLabels
void _general

export const serviceClassOptions: Record<ServiceClass, string> = { '': 'Servicio común', ...differentialLabels, ...specialLabels }
export const serviceClassGroups: { label?: string; keys: ServiceClass[] }[] = [
  { keys: [''] },
  { label: 'Regímenes diferenciales', keys: Object.keys(differentialLabels) as DifferentialRegime[] },
  { label: 'Regímenes especiales', keys: Object.keys(specialLabels) as SpecialRegime[] },
]

const isSpecial = (value: ServiceClass): value is SpecialRegime => value in specialLabels

export const serviceClassOf = ({ regimen_especial, regimen_diferencial }: ServiceInput): ServiceClass =>
  regimen_especial ?? regimen_diferencial ?? ''

/** Qué cambia en el servicio al elegir su clase. Lo docente se borra si deja de serlo: la API lo rechaza en otro. */
export function serviceClassChange(value: ServiceClass): Partial<ServiceInput> {
  return {
    regimen_diferencial: value && !isSpecial(value) ? value : undefined,
    regimen_especial: isSpecial(value) ? value : undefined,
    ...(value === 'docente' ? {} : { escuela_desfavorable: undefined }),
    ...(value === 'docente' || value === 'docente_universitario' ? {} : { frente_a_alumnos: undefined }),
  }
}
