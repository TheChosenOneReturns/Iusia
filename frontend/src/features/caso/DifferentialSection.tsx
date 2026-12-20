import type { FlightHoursInput, ServiceInput } from './caseDraft'
import { CaseInput } from './CaseFields'
import { DifferentialActivityFields } from './DifferentialActivityFields'
import { activitiesOf } from './differentialCatalog'
import { differentialLabels, manualActivity, usesFlightHours, usesInsalubrityDeclaration } from './differentialRegime'
import { FlightHoursFields } from './FlightHoursFields'
import { InsalubrityDeclarationFields } from './InsalubrityDeclarationFields'
import type { DifferentialDraft } from './useDifferentialDraft'

/**
 * Lo que la carga pide debajo de los servicios diferenciales: un bloque por régimen, con su actividad, sus reglas y los
 * datos de cada servicio (horas de vuelo y declaración de insalubridad), y la fecha de la solicitud si alguno la usa.
 */
export function DifferentialSection({ note, draft, sex, errors, requestDate, onService, onRequestDate, clearErrors }: {
  /** Qué efecto tienen estos servicios, si no es el de la jubilación ordinaria del régimen general (T-166). */
  note?: string
  draft: DifferentialDraft
  sex: string
  errors: Record<string, string>
  requestDate: string
  onService: (index: number, change: Partial<ServiceInput>) => void
  onRequestDate: (value: string) => void
  /** Borra las claves de error y las que cuelgan de ellas. */
  clearErrors: (...fields: string[]) => void
}) {
  const { catalog, regimes, rows, mixed, perService } = draft

  function changed(apply: () => void) {
    apply()
    // Otra actividad cambia lo que se le exige a todos los servicios del régimen.
    clearErrors('actividad_diferencial', 'requisitos_diferenciales', ...rows.flatMap(({ index }) =>
      ['regimen_diferencial', 'actividad_diferencial', 'declaracion_insalubridad', 'horas_vuelo'].map((field) => `servicios.${index}.${field}`)))
  }

  return (
    <>
      {note && <p className="m-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 sm:px-4">{note}</p>}
      {!note && mixed && (
        <p className="m-0 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 sm:px-4">
          Con más de una actividad diferencial, la edad y los servicios se prorratean entre todas (Decreto 8525/68 art. 16).
          {regimes.includes('construccion') && ' Si la construcción reúne 144 meses en los últimos 180, rigen los requisitos de la Ley 26.494.'}
        </p>
      )}
      {regimes.map((regime, position) => {
        const own = rows.filter((row) => row.regime === regime)
        const flights = own.filter(({ choice }) => usesFlightHours(choice))
        const functions = flights[0]?.detail?.bonificacion_horas_vuelo
        const declarations = own.filter(({ choice }) => usesInsalubrityDeclaration(regime, choice))
        const thresholds = draft.thresholdsOf(regime)
        return (
          <DifferentialActivityFields key={regime} regime={regime} sex={sex} rows={own} folded={mixed} errors={errors}
            activities={activitiesOf(catalog.data, regime)} pending={catalog.isPending}
            // Con más de un régimen, el aviso va una sola vez.
            failed={catalog.isError && position === 0} onRetry={() => void catalog.refetch()}
            choice={draft.choiceOf(regime)} onChoice={(choice) => changed(() => draft.changeActivity(regime, choice))}
            perService={regime === 'tareas_penosas' && draft.admitsPerService ? {
              active: perService,
              onToggle: (active) => changed(() => draft.changePerService(active)),
              onChoice: (index, actividad_diferencial) => changed(() => onService(index, { actividad_diferencial })),
            } : undefined}
          >
            {own.some(({ choice }) => choice === manualActivity) && (
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-bold text-slate-700">Requisitos declarados · {differentialLabels[regime]}</legend>
                <p className="mb-3 mt-0 text-sm text-slate-700">
                  Ingresá la edad y los años de servicios que exige la norma de la actividad.
                  {perService && regime === 'tareas_penosas' && ' Valen para todos los servicios con «Otra actividad».'}
                </p>
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <CaseInput id={'diferencial-edad-' + regime} label="Edad exigida por el régimen" inputMode="numeric" required
                    value={thresholds.edad} error={errors['requisitos_diferenciales.edad']}
                    onChange={(value) => { draft.changeThreshold(regime, 'edad', value); clearErrors('requisitos_diferenciales.edad') }} />
                  <CaseInput id={'diferencial-anios-' + regime} label="Años de servicios exigidos" inputMode="numeric" required
                    value={thresholds.anios_servicios} error={errors['requisitos_diferenciales.anios_servicios']}
                    onChange={(value) => { draft.changeThreshold(regime, 'anios_servicios', value); clearErrors('requisitos_diferenciales.anios_servicios') }} />
                </div>
              </fieldset>
            )}
            {functions && (
              <FlightHoursFields rows={flights} functions={functions} errors={errors}
                onChange={(index, horas_vuelo: FlightHoursInput) => onService(index, { horas_vuelo })} />
            )}
            {declarations.length > 0 && (
              <InsalubrityDeclarationFields rows={declarations} folded={declarations.every(({ choice }) => choice === manualActivity)} errors={errors}
                onChange={(index, declaracion_insalubridad) => onService(index, { declaracion_insalubridad })} />
            )}
          </DifferentialActivityFields>
        )
      })}
      {draft.showsRequestDate && (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput id="fecha_solicitud" label="Fecha de la solicitud" type="date"
            hint="Opcional. La ventana de meses termina en el cese o en la solicitud, la que dé más meses en el régimen."
            value={requestDate} error={errors.fecha_solicitud}
            onChange={(value) => { onRequestDate(value); clearErrors('fecha_solicitud') }} />
        </div>
      )}
    </>
  )
}
