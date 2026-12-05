import type { ReactNode } from 'react'
import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { CaseSelect, secondaryButton } from './CaseFields'
import {
  catalogMethods, differentialLabels, manualActivity, modalityLabels, requiresDeclaredThresholds,
  type ActivityChoice, type ActivityDetail, type DifferentialRegime,
} from './differentialRegime'

const sexNames = { mujer: 'mujer', varon: 'varón' } as const

/** Edad del régimen: la del sexo del caso o, si todavía no se eligió, las dos. */
function regimeAge({ edad_varon, edad_mujer }: ActivityDetail, sex: string) {
  if (edad_varon === edad_mujer) return `${edad_varon} años`
  if (sex === 'mujer' || sex === 'varon') return `${sex === 'mujer' ? edad_mujer : edad_varon} años (${sexNames[sex]})`
  return `${edad_varon} años (varón) · ${edad_mujer} (mujer)`
}

function ActivityCard({ detail, sex }: { detail: ActivityDetail; sex: string }) {
  const facts = [
    ['Edad del régimen', regimeAge(detail, sex)],
    ['Servicios del régimen', `${detail.anios_servicios} años`],
    ['Con servicios comunes', catalogMethods[detail.metodo]],
    ['Modalidad de los servicios', modalityLabels[detail.modalidad]],
  ] as const
  return (
    <section aria-label={'Reglas de la actividad: ' + detail.actividad}
      className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/45 p-3 sm:p-4">
      <div className="grid gap-1.5">
        <p className="m-0 font-semibold text-slate-900">{detail.actividad}</p>
        <span className="justify-self-start"><NormBadge norma={detail.norma} fuente="Texto oficial" fuenteUrl={detail.fuente_url} /></span>
      </div>
      <dl className="m-0 grid gap-3 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-slate-600">{label}</dt>
            <dd className="m-0 font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <ul aria-label="Reglas" className="m-0 grid gap-2.5 list-none p-0 text-sm text-slate-700">
        {detail.reglas.map(({ regla, norma, fuente_url }) => (
          <li key={regla} className="grid gap-1">
            <span>{regla}</span>
            <span className="justify-self-start"><NormBadge norma={norma} fuente="Texto oficial" fuenteUrl={fuente_url} /></span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * La actividad del régimen diferencial (contrato T-48). En tareas penosas, discapacidad y ceguera se elige del
 * catálogo o, si no está, se declaran los requisitos de su norma (los campos llegan como `children`). Construcción y
 * rural tienen una sola actividad, que la API aplica sin que llegue: se muestran sus reglas.
 */
export function DifferentialActivityFields({ regime, sex, activities, pending, failed, onRetry, choice, error, onChoice, children }: {
  regime: DifferentialRegime
  sex: string
  /** Las actividades del régimen, ya filtradas. */
  activities: readonly ActivityDetail[]
  pending: boolean
  failed: boolean
  onRetry: () => void
  choice: ActivityChoice
  error?: string
  onChoice: (choice: ActivityChoice) => void
  children?: ReactNode
}) {
  const declares = requiresDeclaredThresholds(regime)
  const detail = declares ? activities.find(({ codigo }) => codigo === choice) : activities[0]
  const options = Object.fromEntries([
    ...activities.map(({ codigo, actividad }) => [codigo, actividad]),
    [manualActivity, 'Otra actividad: cargar la edad y los años de su norma'],
  ]) as Record<Exclude<ActivityChoice, ''>, string>

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-bold text-slate-700">Actividad · {differentialLabels[regime]}</legend>
      {declares ? (
        <CaseSelect<Exclude<ActivityChoice, ''>> id="actividad_diferencial" label="Actividad del régimen" required emptyLabel="Elegí la actividad"
          hint={pending ? 'Consultando el catálogo de actividades…' : 'Cada actividad del catálogo trae sus requisitos, con la norma y la fuente oficial.'}
          options={options} value={choice} error={error} onChange={onChoice} />
      ) : (
        <p className="m-0 text-sm text-slate-700">
          {differentialLabels[regime]} tiene una sola actividad en el catálogo, y el cálculo la aplica sin elegirla.
        </p>
      )}
      {failed && (
        <div role="status" className="callout-banner is-warning grid gap-2">
          <p className="m-0">
            No pudimos leer el catálogo de actividades.
            {declares ? ' Podés cargar la edad y los años de la norma con «Otra actividad», o volver a intentar.' : ' El cálculo aplica igual sus reglas.'}
          </p>
          <button type="button" className={secondaryButton + ' justify-self-start'} onClick={onRetry}>Volver a consultar el catálogo</button>
        </div>
      )}
      {detail && <ActivityCard detail={detail} sex={sex} />}
      {children}
    </fieldset>
  )
}
