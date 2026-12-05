import { apiClient, apiEnv } from '../../api/client'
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

/**
 * Ejemplo del contrato que se le pide a Prism: el mock devuelve uno fijo para cualquier solicitud válida.
 * Con servicios diferenciales: construcción (T-48, prorrateo subsidiario), rural y, para tareas penosas,
 * discapacidad o ceguera, minas subterráneas, que cumple por el régimen general.
 */
export function initialExample(body: Request) {
  const differential = body.servicios.find((service) => service.regimen_diferencial)?.regimen_diferencial
  if (body.regimen_especial) return 'regimen_docente'
  if (differential === 'construccion') return 'construccion_prorrateo_subsidiario'
  if (differential === 'rural') return 'regimen_diferencial_rural'
  if (differential) return 'tareas_penosas_regimen_general'
  if (body.otras_prestaciones !== undefined) return 'con_otra_prestacion'
}

function requestInitial(body: Request) {
  const example = initialExample(body)
  const headers = apiEnv.mode === 'mock' && example ? { Prefer: 'example=' + example } : undefined
  return apiClient.POST('/v1/haber-inicial', { body, headers })
}

export async function calculateInitial(body: Request, compare: boolean) {
  const criterion = body.criterio_actualizacion ?? 'oficial'
  if (!compare) {
    const { data, error } = await requestInitial(body)
    if (!data) return { error }
    const calculation: InitialCalculation = {
      result: data,
      criterion: body.promedio_actualizado === undefined ? criterion : undefined,
    }
    return { calculation }
  }

  const alternative = criterion === 'oficial' ? 'judicial_isbic' : 'oficial'
  const fallback = 'El motor no devolvió un resultado para este criterio.'
  const [primary, alternate] = await Promise.all([
    requestInitial(body).catch(() => undefined),
    requestInitial({ ...body, criterio_actualizacion: alternative }).catch(() => undefined),
  ])
  if (!primary?.data) {
    if (!alternate?.data) return { error: primary?.error ?? alternate?.error }
    const calculation: InitialCalculation = {
      result: alternate.data,
      criterion: alternative,
      comparison: { criterion, error: primary?.error?.mensaje ?? fallback },
    }
    return { calculation }
  }

  let comparison: Comparison
  if (!alternate?.data) {
    comparison = { criterion: alternative, error: alternate?.error?.mensaje ?? fallback }
  } else if (alternate.data.version_datos !== primary.data.version_datos) {
    comparison = { criterion: alternative, error: 'El motor usó versiones distintas de los datos.' }
  } else {
    comparison = { criterion: alternative, result: alternate.data }
  }
  return { calculation: { result: primary.data, criterion, comparison } }
}

export function comparisonAmounts(primary: Result, alternative: Result) {
  const primaryRegime = primary.regimen_especial
  const alternateRegime = alternative.regimen_especial
  return [
    ['Haber inicial bruto', primary.haber_inicial, alternative.haber_inicial],
    ['Promedio actualizado', primary.promedio_actualizado, alternative.promedio_actualizado],
    ['PBU', primary.componentes.pbu, alternative.componentes.pbu],
    ['PC', primary.componentes.pc, alternative.componentes.pc],
    ['PAP', primary.componentes.pap, alternative.componentes.pap],
    ...(primaryRegime && alternateRegime ? [
      ['Haber del régimen general', primaryRegime.haber_general, alternateRegime.haber_general],
      ['Suplemento del régimen especial', primaryRegime.suplemento, alternateRegime.suplemento],
    ] as const : []),
    ['Haber sin topes', primary.haber_sin_topes, alternative.haber_sin_topes],
  ] as const
}
