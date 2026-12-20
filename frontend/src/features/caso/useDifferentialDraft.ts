import { useCaseField } from '../../lib/caso/caseStore'
import type { ServiceInput } from './caseDraft'
import { useDifferentialCatalog } from './differentialCatalog'
import {
  choiceIssues, differentialPayload, differentialRows, emptyThresholds, mixesActivities, modalityIssues, type Thresholds,
} from './differentialDraft'
import { manualActivity, usesRequestDate, type ActivityChoice, type DifferentialRegime } from './differentialRegime'

/**
 * Las actividades diferenciales de la carga (contratos T-48, T-121 y T-139): qué régimen y qué actividad tiene cada
 * servicio, y lo que viaja a la API. La actividad se elige para todo el régimen o, en tareas penosas, para cada servicio.
 */
export function useDifferentialDraft({ services, changeService, proratesAll }: {
  services: readonly (ServiceInput & { id: number })[]
  changeService: (index: number, change: Partial<ServiceInput>) => void
  /** La jubilación ordinaria del régimen general: la única que evalúa discapacidad y ceguera sobre todos los servicios. */
  proratesAll: boolean
}) {
  const [thresholdsByRegime, setThresholdsByRegime] = useCaseField<Partial<Record<DifferentialRegime, Thresholds>>>('carga.requisitos', {})
  const [activityByRegime, setActivityByRegime] = useCaseField<Partial<Record<DifferentialRegime, ActivityChoice>>>('carga.actividad', {})
  const [storedPerService, setPerService] = useCaseField<boolean | undefined>('carga.actividadPorServicio', undefined)
  const regimes = [...new Set(services.flatMap((service) => service.regimen_diferencial ? [service.regimen_diferencial] : []))]
  const catalog = useDifferentialCatalog(regimes.length > 0)

  const thresholdsOf = (regime: DifferentialRegime) => thresholdsByRegime[regime] ?? emptyThresholds
  function choiceOf(regime: DifferentialRegime): ActivityChoice {
    const { edad, anios_servicios } = thresholdsOf(regime)
    // Un borrador anterior a T-55 tiene los requisitos declarados y no la actividad: es la carga manual.
    return activityByRegime[regime] ?? (edad || anios_servicios ? manualActivity : '')
  }
  // Un caso que ya trae la actividad en sus servicios la muestra ahí.
  const perService = regimes.includes('tareas_penosas') && (storedPerService
    ?? services.some((service) => service.regimen_diferencial === 'tareas_penosas' && service.actividad_diferencial))
  const rows = differentialRows(services, { catalog: catalog.data, perService, choiceOf })
  const hazardous = rows.filter(({ regime }) => regime === 'tareas_penosas')

  return {
    regimes,
    rows,
    catalog,
    perService,
    mixed: mixesActivities(rows),
    /** Con un solo servicio en tareas penosas no hay nada que separar. */
    admitsPerService: hazardous.length > 1 || perService,
    showsRequestDate: regimes.some(usesRequestDate),
    thresholdsOf,
    choiceOf: (regime: DifferentialRegime) => rows.find((row) => row.regime === regime)?.choice ?? '',
    changeActivity(regime: DifferentialRegime, choice: ActivityChoice) {
      setActivityByRegime((current) => ({ ...current, [regime]: choice }))
      // Lo elegido por servicio en una separación anterior ya no vale.
      for (const { index, service } of rows) {
        if (service.regimen_diferencial === regime && service.actividad_diferencial) changeService(index, { actividad_diferencial: undefined })
      }
    },
    changeThreshold: (regime: DifferentialRegime, field: keyof Thresholds, value: string) =>
      setThresholdsByRegime((current) => ({ ...current, [regime]: { ...(current[regime] ?? emptyThresholds), [field]: value } })),
    /** Al separar, cada servicio arranca con la actividad que ya tenía; al volver, queda la del primero. */
    changePerService(next: boolean) {
      if (next) {
        for (const { index, service, choice } of hazardous) {
          if (!service.actividad_diferencial && choice) changeService(index, { actividad_diferencial: choice })
        }
      } else {
        const choice = hazardous.find((row) => row.choice)?.choice
        if (choice) setActivityByRegime((current) => ({ ...current, tareas_penosas: choice }))
      }
      setPerService(next)
    },
    choiceIssues: (sex: string) => choiceIssues(rows, { perService, sex, proratesAll }),
    modalityIssues: () => modalityIssues(rows),
    payload: () => differentialPayload(services, rows, thresholdsOf),
  }
}

export type DifferentialDraft = ReturnType<typeof useDifferentialDraft>
