import type { ZodIssue } from 'zod'
import { formatIsoDate } from '../../lib/format'
import { withDifferentialData, type ServiceInput } from './caseDraft'
import { activitiesOf } from './differentialCatalog'
import {
  admitsSex, differentialLabels, manualActivity, modalityLabels, requiresDeclaredThresholds, sexLimit, usesFlightHours,
  usesInsalubrityDeclaration,
  type ActivityChoice, type ActivityDetail, type DifferentialRegime,
} from './differentialRegime'

export interface ServiceRow {
  /** El lugar del servicio en la carga, desde 0. */
  index: number
  id: number
  service: ServiceInput
}

/** Un servicio diferencial con la actividad que le toca: la suya, la de su régimen o la única que tiene el régimen. */
export interface DifferentialRow extends ServiceRow {
  regime: DifferentialRegime
  /** Vacía en construcción y rural, que no eligen, o si falta elegirla. */
  choice: ActivityChoice
  detail?: ActivityDetail
}

export const emptyThresholds = { edad: '', anios_servicios: '' }
export type Thresholds = typeof emptyThresholds

/** «Horas del servicio 2 · 01/11/2006 al 31/10/2016», para nombrar los datos que se cargan lejos de su servicio. */
export const serviceTitle = (name: string, { index, service: { desde, hasta } }: ServiceRow) =>
  `${name} ${index + 1}${desde && hasta ? ` · ${formatIsoDate(desde)} al ${formatIsoDate(hasta)}` : ''}`

/** Los servicios diferenciales de la carga, cada uno con su actividad y las reglas del catálogo. */
export function differentialRows(services: readonly (ServiceInput & { id: number })[], { catalog, perService, choiceOf }: {
  catalog: readonly ActivityDetail[] | undefined
  /** Las tareas penosas llevan la actividad en cada servicio. */
  perService: boolean
  /** La actividad elegida para todo el régimen. */
  choiceOf: (regime: DifferentialRegime) => ActivityChoice
}): DifferentialRow[] {
  return services.flatMap((service, index) => {
    const regime = service.regimen_diferencial
    if (!regime) return []
    const activities = activitiesOf(catalog, regime)
    const row = { index, id: service.id, service, regime }
    if (!requiresDeclaredThresholds(regime)) return [{ ...row, choice: '' as const, detail: activities[0] }]
    const chosen = regime === 'tareas_penosas' && perService ? service.actividad_diferencial ?? '' : choiceOf(regime)
    const detail = activities.find(({ codigo }) => codigo === chosen)
    return [{ ...row, choice: detail || chosen === manualActivity ? chosen : '' as const, detail }]
  })
}

/** Si el caso tiene más de una actividad diferencial: la API prorratea entre todas (contrato T-139). */
export const mixesActivities = (rows: readonly DifferentialRow[]) =>
  new Set(rows.map(({ regime, choice }) => `${regime}:${choice}`)).size > 1

/** La clave del error de la actividad: la del servicio, si la lleva cada uno, o la de su régimen. */
const activityPath = (row: DifferentialRow, perService: boolean) =>
  perService && row.regime === 'tareas_penosas' ? ['servicios', row.index, 'actividad_diferencial'] : ['actividad_diferencial', row.regime]

/** Lo que la API rechaza con 422 al elegir las actividades, dicho antes de mandar la solicitud. */
export function choiceIssues(rows: readonly DifferentialRow[], { perService, sex, proratesAll = true }: {
  perService: boolean
  sex: string
  /** En la jubilación ordinaria del régimen general. En las demás, discapacidad y ceguera cuentan como comunes (T-166). */
  proratesAll?: boolean
}): ZodIssue[] {
  const mixed = mixesActivities(rows)
  const declared = [...new Set(rows.filter(({ choice }) => choice === manualActivity).map(({ regime }) => regime))]
  return rows.flatMap((row) => {
    const issue = (message: string) => [{ code: 'custom' as const, path: activityPath(row, perService), message }]
    const { regime, choice, detail } = row
    if (requiresDeclaredThresholds(regime) && choice === '') {
      return issue('Elegí la actividad del catálogo o «Otra actividad» para cargar los requisitos de su norma.')
    }
    if (detail && !admitsSex(detail, sex)) {
      return issue(`La norma de esta actividad es ${sexLimit(detail)?.toLowerCase()}. Elegí otra o revisá el dato del caso.`)
    }
    // Discapacidad y ceguera miran todos los servicios, y ninguna norma las prorratea con otro régimen diferencial.
    if (proratesAll && mixed && requiresDeclaredThresholds(regime) && detail?.metodo === 'requisitos_propios') {
      return issue(`${differentialLabels[regime]} tiene requisitos propios sobre todos los servicios y no se combina con otra actividad diferencial. Dejá los demás como servicios comunes.`)
    }
    if (choice === manualActivity && regime !== declared[0]) {
      return issue(`La edad y los años declarados valen para un solo régimen, y ya los usa ${differentialLabels[declared[0]]}. Elegí la actividad del catálogo.`)
    }
    return []
  })
}

/** Qué efecto tienen los servicios diferenciales en lo que se pide (contrato T-166). En la ordinaria del general, el de siempre. */
export function differentialNote(prestacion: string, regimen: string) {
  if (prestacion === 'jubilacion_ordinaria' && regimen === 'general') return undefined
  return regimen === 'docente' && prestacion === 'jubilacion_ordinaria'
    ? 'Si los años docentes no alcanzan, estos servicios se prorratean con ellos, con la edad y los años de su régimen. Discapacidad y ceguera cuentan como servicios comunes.'
    : 'En lo que elegiste, estos servicios cuentan como cualquier otro con aportes. La actividad se usa para evaluar también la jubilación ordinaria.'
}

/** La modalidad sale del catálogo: un servicio del régimen de otro tipo da 422 (contrato T-48). */
export const modalityIssues = (rows: readonly DifferentialRow[]): ZodIssue[] => rows.flatMap(({ index, service, detail }) =>
  detail && detail.modalidad !== 'cualquiera' && service.tipo !== detail.modalidad ? [{
    code: 'custom' as const, path: ['servicios', index, 'regimen_diferencial'],
    message: `La actividad exige servicios ${modalityLabels[detail.modalidad].toLowerCase()}.`,
  }] : [])

/**
 * Lo diferencial de la solicitud. Con una sola actividad va en la raíz, como siempre; con más de una, cada servicio lleva
 * la suya. Los requisitos declarados valen para los servicios con «Otra actividad», que no llevan ninguna.
 */
export function differentialPayload(
  services: readonly ServiceInput[], rows: readonly DifferentialRow[], thresholdsOf: (regime: DifferentialRegime) => Thresholds,
) {
  const mixed = mixesActivities(rows)
  const codeOf = (row?: DifferentialRow) => row?.choice && row.choice !== manualActivity ? row.choice : undefined
  const declared = rows.find(({ choice }) => choice === manualActivity)
  return {
    servicios: services.map((service, index) => {
      const row = rows.find((candidate) => candidate.index === index)
      return withDifferentialData(service, row && {
        declaration: usesInsalubrityDeclaration(row.regime, row.choice),
        flightHours: usesFlightHours(row.choice),
        activity: mixed ? codeOf(row) : undefined,
      })
    }),
    actividad_diferencial: mixed ? undefined : codeOf(rows[0]),
    requisitos_diferenciales: declared ? thresholdsOf(declared.regime) : undefined,
  }
}
