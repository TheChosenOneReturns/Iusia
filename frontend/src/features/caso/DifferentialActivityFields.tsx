import type { ReactNode } from 'react'
import { BadgePercent, FileCheck2 } from 'lucide-react'
import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { ActivityPicker } from './ActivityPicker'
import { CaseSelect, FoldedField, secondaryButton } from './CaseFields'
import { serviceTitle, type DifferentialRow } from './differentialDraft'
import {
  activityAge, activityRequirements, activityYears, catalogMethods, differentialLabels, manualActivity, modalityLabels,
  requiresDeclaredThresholds, sexLimit,
  type ActivityChoice, type ActivityDetail, type DifferentialRegime,
} from './differentialRegime'

type Rule = ActivityDetail['reglas'][number]

/** Una regla del catálogo, con su norma y el enlace al texto oficial. */
function RuleText({ rule: { regla, norma, fuente_url } }: { rule: Rule }) {
  return (
    <>
      <span>{regla}</span>
      <span className="justify-self-start"><NormBadge norma={norma} fuente="Texto oficial" fuenteUrl={fuente_url} /></span>
    </>
  )
}

function ActivityCard({ detail, sex }: { detail: ActivityDetail; sex: string }) {
  const limit = sexLimit(detail)
  const facts = [
    ['Edad del régimen', activityAge(detail, sex)],
    ['Servicios del régimen', activityYears(detail, sex)],
    ['Con servicios comunes', catalogMethods[detail.metodo]],
    ['Modalidad de los servicios', modalityLabels[detail.modalidad]],
    ...(limit ? [['Afiliados', limit]] : []),
  ]
  return (
    <section aria-label={'Reglas de la actividad: ' + detail.actividad}
      className="actividad-tarjeta grid min-w-0 gap-4 rounded-lg border border-slate-200 bg-slate-50/45 p-3 sm:p-4">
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
      <div className="grid gap-2">
        <h3 className="m-0 text-sm font-semibold text-slate-900">Reglas</h3>
        <ul aria-label="Reglas" className="m-0 grid gap-2.5 list-none p-0 text-sm text-slate-700">
          {detail.reglas.map((rule) => <li key={rule.regla} className="grid gap-1"><RuleText rule={rule} /></li>)}
        </ul>
      </div>
      {detail.prueba && (
        <div className="actividad-dato">
          <FileCheck2 aria-hidden="true" size={18} strokeWidth={1.75} className="actividad-dato-icono" />
          <div className="grid min-w-0 gap-2">
            <h3 className="m-0 text-sm font-semibold text-slate-900">Cómo se prueba</h3>
            <ul aria-label="Cómo se prueba" className="m-0 grid gap-2.5 list-none p-0 text-sm text-slate-700">
              {detail.prueba.map((rule) => <li key={rule.regla} className="grid gap-1"><RuleText rule={rule} /></li>)}
            </ul>
          </div>
        </div>
      )}
      {detail.contribucion_adicional && (
        <div className="actividad-dato">
          <BadgePercent aria-hidden="true" size={18} strokeWidth={1.75} className="actividad-dato-icono" />
          <div className="grid min-w-0 gap-1 text-sm text-slate-700">
            <h3 className="m-0 text-sm font-semibold text-slate-900">
              {detail.modalidad === 'autonomo' ? 'Aporte adicional' : 'Contribución adicional'}
            </h3>
            <RuleText rule={detail.contribucion_adicional} />
            <p className="m-0 text-xs text-slate-600">
              {detail.modalidad === 'autonomo'
                ? 'Es un dato informativo: no entra en el cálculo.'
                : 'Es un dato informativo: no entra en el cálculo. Si el empleador la ingresó, el servicio figura como diferencial en sus declaraciones juradas.'}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

/**
 * La actividad del régimen diferencial (contratos T-48, T-121 y T-139). En tareas penosas, discapacidad y ceguera se elige
 * del catálogo o, si no está, se declaran los requisitos de su norma (los campos llegan como `children`). Las de tareas
 * penosas se buscan por rubro y, si los servicios son de actividades distintas, cada uno lleva la suya; las otras dos, una
 * lista común. Construcción y rural tienen una sola actividad, que la API aplica sin que llegue: se muestran sus reglas.
 */
export function DifferentialActivityFields({
  regime, sex, activities, pending, failed, onRetry, rows, folded, perService, choice, errors, onChoice, children,
}: {
  regime: DifferentialRegime
  sex: string
  /** Las actividades del régimen, ya filtradas. */
  activities: readonly ActivityDetail[]
  pending: boolean
  failed: boolean
  onRetry: () => void
  /** Los servicios del régimen. */
  rows: readonly DifferentialRow[]
  /** Con más de una actividad en el caso, las reglas van plegadas. */
  folded: boolean
  /** Solo en tareas penosas con más de un servicio: si cada uno lleva su actividad. */
  perService?: { active: boolean; onToggle: (active: boolean) => void; onChoice: (index: number, choice: ActivityChoice) => void }
  choice: ActivityChoice
  errors: Record<string, string>
  onChoice: (choice: ActivityChoice) => void
  children?: ReactNode
}) {
  const declares = requiresDeclaredThresholds(regime)
  const details = [...new Set(rows.flatMap((row) => row.detail ?? []))]
  const options = Object.fromEntries([
    ...activities.map(({ codigo, actividad }) => [codigo, actividad]),
    [manualActivity, 'Otra actividad: cargar la edad y los años de su norma'],
  ]) as Record<Exclude<ActivityChoice, ''>, string>
  const field = {
    id: 'actividad-' + regime,
    label: 'Actividad del régimen',
    required: true,
    error: errors['actividad_diferencial.' + regime],
    hint: pending ? 'Consultando el catálogo de actividades…'
      : regime === 'tareas_penosas' && activities.length > 0
        ? `${activities.length} actividades por rubro, cada una con sus requisitos, su norma y la fuente oficial.`
        : 'Cada actividad del catálogo trae sus requisitos, con la norma y la fuente oficial.',
  }

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-bold text-slate-700">Actividad · {differentialLabels[regime]}</legend>
      {perService && (
        <label className="flex min-h-12 items-center gap-2">
          <input name="actividad-por-servicio" type="checkbox" checked={perService.active} className="size-5 shrink-0 accent-accent"
            onChange={(event) => perService.onToggle(event.target.checked)} />
          Los servicios son de actividades distintas
        </label>
      )}
      {!declares ? (
        <p className="m-0 text-sm text-slate-700">
          {differentialLabels[regime]} tiene una sola actividad en el catálogo, y el cálculo la aplica sin elegirla.
        </p>
      ) : perService?.active ? (
        <>
          <p className="m-0 text-sm text-slate-600">{field.hint}</p>
          {rows.map((row) => (
            <ActivityPicker key={row.id} id={'actividad-servicio-' + row.id} label={serviceTitle('Actividad del servicio', row)} required
              error={errors[`servicios.${row.index}.actividad_diferencial`]} activities={activities} sex={sex} choice={row.choice}
              onChoice={(value) => perService.onChoice(row.index, value)} />
          ))}
        </>
      ) : regime === 'tareas_penosas' ? (
        <ActivityPicker {...field} activities={activities} sex={sex} choice={choice} onChoice={onChoice} />
      ) : (
        <CaseSelect<Exclude<ActivityChoice, ''>> {...field} emptyLabel="Elegí la actividad" options={options} value={choice} onChange={onChoice} />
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
      {details.map((detail) => folded ? (
        <FoldedField key={detail.codigo} title={detail.actividad} value={`${activityRequirements(detail, sex)} · ${detail.norma}`} open={false}>
          <ActivityCard detail={detail} sex={sex} />
        </FoldedField>
      ) : <ActivityCard key={detail.codigo} detail={detail} sex={sex} />)}
      {children}
    </fieldset>
  )
}
