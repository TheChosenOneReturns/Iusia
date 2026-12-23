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
  /**
   * La solicitud que produjo `result`, tal como se envió. Va con el caso guardado y es la que el servidor vuelve a
   * correr para sellarlo (T-58): el caso de ejemplo y una solicitud abierta desde Inicio no pasan por la revisión del wizard.
   */
  request?: Request
}

/** Con 10 años docentes o más, pero menos de los que pide la Ley 24.016 art. 3: solo elige el ejemplo del mock. */
function proratesTeaching({ anios_servicios_regimen: years = 0, anios_frente_a_alumnos: teaching = 0 }: NonNullable<Request['regimen_especial']>) {
  return years >= 10 && years < (teaching >= 10 ? 25 : 30)
}

/** Todos los servicios son docentes: no hay con qué prorratear y la edad puede compensar (T-184). Solo elige el ejemplo. */
function onlyTeaching(body: Request) {
  const days = body.servicios.reduce((total, { desde, hasta }) => total + (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 + 1, 0)
  return days / 365.25 < (body.regimen_especial?.anios_servicios_regimen ?? 0) + 1
}

/**
 * Ejemplo del contrato que se le pide a Prism: el mock devuelve uno fijo para cualquier solicitud válida.
 * Regímenes especiales (T-50): simultaneidad, magistrado con cargos y límite, título de ejecución, docente con cargos y
 * deducción, con la bonificación de 4 por 3, prorrateado con servicios comunes (T-130), sin los años del régimen (T-163)
 * o con la remuneración del cargo.
 * Con servicios diferenciales: construcción (T-48, prorrateo subsidiario), rural, petroleros, camioneros autónomos y la
 * declaración de insalubridad (T-121). Un petrolero sin servicios comunes pide el de los años equivalentes (T-127), que
 * trae las dos lecturas. Aeronavegantes, la Antártida y un caso con más de una actividad tienen el suyo (T-139). Para las
 * demás tareas penosas, discapacidad o ceguera, minas subterráneas, que cumple por el régimen general. La jubilación de la
 * Ley 27.675 (T-133) tiene dos: con y sin años por hijos; con un régimen especial, el del docente (T-178).
 */
export function initialExample(body: Request) {
  const regimes = new Set(body.servicios.flatMap((service) => service.regimen_diferencial ?? []))
  const [differential] = regimes
  const special = body.regimen_especial
  if (body.prestacion === 'jubilacion_ley_27675') {
    if (special) return 'jubilacion_ley_27675_docente'
    return body.afiliado.hijos ? 'jubilacion_ley_27675_con_hijos' : 'jubilacion_ley_27675'
  }
  if (special) {
    if (special.simultaneidad) return 'universitaria_simultanea'
    if (body.regimen === 'magistrado' && (special.anios_servicios_regimen ?? 15) < 15 && (special.anios_continuos_regimen ?? 0) < 10) {
      return 'magistrado_prorrata_tempore'
    }
    if (body.regimen === 'magistrado' || body.regimen === 'servicio_exterior') return 'magistrado_por_cargos'
    if (special.titulo_ejecucion) return 'docente_con_titulo'
    if (body.regimen === 'docente' && !special.anios_escuelas_desfavorables && proratesTeaching(special) && onlyTeaching(body)) return 'docente_con_compensacion'
    if (special.cargos) return 'docente_con_deduccion'
    if (body.regimen === 'docente' && proratesTeaching(special) && regimes.size > 0) return 'docente_con_diferenciales'
    if (special.anios_escuelas_desfavorables) return 'docente_con_bonificacion'
    if (body.regimen === 'docente' && proratesTeaching(special)) return 'docente_con_prorrateo'
    if (body.regimen === 'docente' && (special.anios_servicios_regimen ?? 0) < 10) return 'docente_por_el_regimen_general'
    return 'regimen_docente'
  }
  const cajas = new Set(body.servicios.map(({ caja }) => caja))
  if (cajas.has('profesional')) return 'caja_profesional'
  if (cajas.has('provincial')) return 'caja_provincial'
  if (regimes.size > 1 || body.servicios.some((service) => service.actividad_diferencial)) return 'dos_actividades_diferenciales'
  if (body.actividad_diferencial === 'decreto_4257_art3') return 'aeronavegante'
  if (body.actividad_diferencial === 'decreto_4257_art4') return 'antartida'
  if (differential === 'construccion') return 'construccion_prorrateo_subsidiario'
  if (differential === 'rural') return 'regimen_diferencial_rural'
  if (body.servicios.some((service) => service.declaracion_insalubridad)) return 'insalubre_con_declaracion_posterior'
  if (body.actividad_diferencial === 'decreto_2136_74') {
    return body.servicios.every((service) => service.regimen_diferencial) ? 'equivalencia_diferencial' : 'tareas_penosas_petrolero'
  }
  if (body.actividad_diferencial === 'ley_20740_autonomo') return 'tareas_penosas_camionero_autonomo'
  if (differential) return 'tareas_penosas_regimen_general'
  if (body.promedio_autonomo !== undefined) return 'dos_promedios'
  if (body.otras_prestaciones !== undefined) return 'con_otra_prestacion'
  if (body.zona_austral) return 'zona_austral'
  if (body.remuneraciones?.some(({ moneda }) => moneda && moneda !== 'pesos')) return 'monedas_anteriores'
  if (body.detalle_promedio) {
    // Con trabajo en dependencia y como autónomo, el ejemplo del anexo III (T-154).
    const tipos = new Set(body.servicios.map(({ tipo }) => tipo))
    return tipos.size > 1 ? 'servicios_simultaneos' : 'detalle_promedio'
  }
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
      request: body,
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
      request: { ...body, criterio_actualizacion: alternative },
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
  return { calculation: { result: primary.data, criterion, comparison, request: body } }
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
      ...(primaryRegime.deduccion && alternateRegime.deduccion
        ? [['Deducción del art. 9 ap. 2', primaryRegime.deduccion, alternateRegime.deduccion] as const]
        : []),
    ] as const : []),
    ['Haber sin topes', primary.haber_sin_topes, alternative.haber_sin_topes],
  ] as const
}
