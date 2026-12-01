import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'

type Request = components['schemas']['HaberInicialSolicitud']
type Result = components['schemas']['HaberInicialResultado']
type Criterion = NonNullable<Request['criterio_actualizacion']>

type Comparison = { criterion: Criterion } & (
  | { result: Result; error?: never }
  | { error: string; result?: never }
)

export type InitialCalculation = {
  result: Result
  criterion?: Criterion
  comparison?: Comparison
}

export async function calculateInitial(body: Request, compare: boolean) {
  const primary = await apiClient.POST('/v1/haber-inicial', { body })
  if (!primary.data) return { error: primary.error }

  const criterion = body.criterio_actualizacion ?? 'oficial'
  const calculation: InitialCalculation = {
    result: primary.data,
    criterion: body.promedio_actualizado === undefined ? criterion : undefined,
  }
  if (!compare) return { calculation }

  const alternative = criterion === 'oficial' ? 'judicial_isbic' : 'oficial'
  const fallback = 'El motor no devolvió el segundo cálculo.'
  try {
    const { data, error } = await apiClient.POST('/v1/haber-inicial', {
      body: { ...body, criterio_actualizacion: alternative },
    })
    if (!data) {
      calculation.comparison = { criterion: alternative, error: error?.mensaje ?? fallback }
    } else if (data.version_datos !== primary.data.version_datos) {
      calculation.comparison = { criterion: alternative, error: 'El motor usó versiones distintas de los datos.' }
    } else {
      calculation.comparison = { criterion: alternative, result: data }
    }
  } catch {
    calculation.comparison = { criterion: alternative, error: fallback }
  }
  return { calculation }
}

export function comparisonAmounts(primary: Result, alternative: Result) {
  return [
    ['Haber inicial bruto', primary.haber_inicial, alternative.haber_inicial],
    ['Promedio actualizado', primary.promedio_actualizado, alternative.promedio_actualizado],
    ['PBU', primary.componentes.pbu, alternative.componentes.pbu],
    ['PC', primary.componentes.pc, alternative.componentes.pc],
    ['PAP', primary.componentes.pap, alternative.componentes.pap],
    ['Haber sin topes', primary.haber_sin_topes, alternative.haber_sin_topes],
  ] as const
}
