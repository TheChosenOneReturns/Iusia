import { PageHeader } from '../../components/ui/PageHeader'
import { ArrowRight, Plus, X, Zap } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ShellLink } from '../../components/layout/ShellLink'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { navigateWithTransition } from '../../lib/viewTransition'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { routeLabels } from '../haber-inicial/haberLabels'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'

const sexOptions = { mujer: 'Mujer', varon: 'Varón' }

type Period = { id: number; desde: string; hasta: string }
type QuickDraft = {
  sexo: string
  fecha_nacimiento: string
  fecha_cese: string
  periodo_alta: string
  promedio: string
  periodos: Period[]
}

const emptyDraft: QuickDraft = {
  sexo: '', fecha_nacimiento: '', fecha_cese: '', periodo_alta: '', promedio: '',
  periodos: [{ id: 0, desde: '', hasta: '' }],
}

/**
 * Cálculo rápido (DESIGN.md §3.8): el modo simulación de `/v1/haber-inicial` en un formulario corto. El contrato
 * exige servicios para contar los años de PC y PAP: el primer período termina en el cese salvo que se cambie, y
 * el profesional escribe cuándo empezó. Valida con las mismas reglas que el wizard.
 */
export function QuickCalculation({
  idPrefix = 'rapido',
  onCalculated,
}: {
  idPrefix?: string
  onCalculated: (calculation: InitialCalculation) => void
}) {
  const navigate = useNavigate()
  const store = useCaseStore()
  const [draft, setDraft] = useCaseField<QuickDraft>('rapido.borrador', emptyDraft)
  const [result, setResult] = useCaseField<InitialCalculation | undefined>('rapido.resultado', undefined)
  // Lo que no se cumple y las otras vías vienen de la API (T-82): sin eso, el haber simulado parecía otorgable.
  const faltan = result?.result.requisitos.filter((r) => !r.cumple) ?? []
  const disponibles = result?.result.alternativas?.filter((via) => via.disponible) ?? []
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState('')
  const id = (name: string) => `${idPrefix}-${name}`

  function edit(change: Partial<QuickDraft>) {
    setDraft((current) => ({ ...current, ...change }))
    setErrors({})
    setApiError('')
    setResult(undefined)
  }

  function editPeriod(periodId: number, change: Partial<Omit<Period, 'id'>>) {
    edit({ periodos: draft.periodos.map((period) => period.id === periodId ? { ...period, ...change } : period) })
  }

  // Las reglas del wizard (zod) se cargan recién al enviar: el formulario va en el paquete de Inicio sin ellas,
  // así no hay un reemplazo que corra el contenido al cargar (CLS).
  async function buildRequest() {
    const { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } = await import('../caso/caseDraft')
    const details = detailsSchema.safeParse({
      periodo_alta: draft.periodo_alta,
      fecha_cese: draft.fecha_cese,
      prestacion: 'jubilacion_ordinaria',
      criterio_actualizacion: 'oficial',
      afiliado: { sexo: draft.sexo, fecha_nacimiento: draft.fecha_nacimiento },
    })
    const services = servicesSchema.safeParse({
      // Sin «hasta», el período termina en el cese: es lo que el formulario muestra como ayuda.
      servicios: draft.periodos.map(({ desde, hasta }) => ({
        desde, hasta: hasta || draft.fecha_cese, tipo: 'dependencia', con_aportes: true,
      })),
    })
    const pay = payDetailsSchema.safeParse({ modo: 'simulacion', promedio_actualizado: draft.promedio })
    const issues = [
      ...(details.error?.issues ?? []),
      ...(services.error?.issues ?? []).map((issue) => ({ ...issue, path: ['periodos', ...issue.path.slice(1)] })),
      ...(pay.error?.issues ?? []).map((issue) => ({ ...issue, path: ['promedio'] })),
    ]
    if (issues.length > 0 || !details.success || !services.success || !pay.success) {
      setErrors(Object.fromEntries(issues.map(({ path, message }) => [path.join('.'), message])))
      return undefined
    }
    return prepareCase(details.data, services.data, pay.data)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const request = await buildRequest()
    if (!request) return
    setBusy(true)
    setApiError('')
    try {
      const response = await calculateInitial(request, false)
      if ('calculation' in response && response.calculation) {
        setResult(response.calculation)
        onCalculated(response.calculation)
      } else {
        setApiError(('error' in response && response.error?.mensaje) || 'El motor no pudo calcular esta simulación.')
      }
    } catch {
      setApiError('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setBusy(false)
    }
  }

  async function completeCase() {
    const request = await buildRequest()
    if (!request) return
    const { loadIntoWizard } = await import('./quickCase')
    loadIntoWizard(store, request)
    navigateWithTransition((to) => void navigate(to), window.location.pathname, '/caso')
  }

  const fieldError = (path: string) => errors[path]

  return (
    <div className="quick-calc">
      <form method="post" noValidate onSubmit={(event) => void submit(event)} aria-labelledby={id('titulo')} className="grid min-w-0 gap-4">
        <h2 id={id('titulo')} className="surface-heading m-0">Datos para simular</h2>
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos antes de simular" />}
        <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <legend className="sr-only">Afiliado, cese y promedio</legend>
          <CaseSelect id={id('sexo')} label="Sexo a efectos del régimen" options={sexOptions} emptyLabel="Seleccioná una opción" required
            value={draft.sexo} error={fieldError('afiliado.sexo')} onChange={(sexo) => edit({ sexo })} />
          <CaseInput id={id('nacimiento')} label="Fecha de nacimiento" type="date" required value={draft.fecha_nacimiento}
            error={fieldError('afiliado.fecha_nacimiento')} onChange={(fecha_nacimiento) => edit({ fecha_nacimiento })} />
          <CaseInput id={id('cese')} label="Fecha de cese" type="date" required value={draft.fecha_cese}
            error={fieldError('fecha_cese')} onChange={(fecha_cese) => edit({ fecha_cese })} />
          <CaseInput id={id('alta')} label="Período de alta" type="month" required value={draft.periodo_alta}
            error={fieldError('periodo_alta')} onChange={(periodo_alta) => edit({ periodo_alta })} />
          <CaseInput id={id('promedio')} label="Promedio actualizado" inputMode="decimal" required value={draft.promedio}
            hint="Importe en pesos, sin separador de miles." error={fieldError('promedio')} onChange={(promedio) => edit({ promedio })} />
        </fieldset>
        <fieldset disabled={busy} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold text-slate-800">Períodos con aportes</legend>
          {draft.periodos.map((period, index) => (
            <div key={period.id} role="group" aria-label={`Período ${index + 1}`} className="grid min-w-0 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
              <CaseInput id={id(`desde-${period.id}`)} label={`Desde (período ${index + 1})`} type="date" required value={period.desde}
                error={fieldError(`periodos.${index}.desde`)} onChange={(desde) => editPeriod(period.id, { desde })} />
              <CaseInput id={id(`hasta-${period.id}`)} label={`Hasta (período ${index + 1})`} type="date" value={period.hasta}
                hint={index === 0 && !period.hasta ? 'Si lo dejás vacío, termina en el cese.' : undefined}
                error={fieldError(`periodos.${index}.hasta`)} onChange={(hasta) => editPeriod(period.id, { hasta })} />
              {draft.periodos.length > 1 && (
                <button type="button" className="inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:mt-[1.625rem]"
                  onClick={() => edit({ periodos: draft.periodos.filter(({ id: other }) => other !== period.id) })}>
                  <X aria-hidden="true" size={15} /> Quitar período {index + 1}
                </button>
              )}
            </div>
          ))}
          <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
            onClick={() => edit({ periodos: [...draft.periodos, { id: Math.max(...draft.periodos.map(({ id: other }) => other)) + 1, desde: '', hasta: '' }] })}>
            <Plus aria-hidden="true" size={16} /> Agregar período
          </button>
        </fieldset>
        {apiError && <p role="alert" className="callout-banner is-danger m-0">{apiError}</p>}
        {busy && <CalculatingState label="Calculando la simulación" />}
        <button type="submit" aria-disabled={busy}
          className="inline-flex min-h-12 items-center gap-2 justify-self-end rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60">
          {busy ? 'Calculando…' : 'Simular haber'} <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>

      {/* En escritorio el resultado va al costado (DESIGN.md §11.3); hasta que llega, el lugar dice qué va a aparecer. */}
      {!result && (
        <aside className="quick-placeholder" aria-hidden="true">
          <span className="pagina-modulo"><Zap size={22} strokeWidth={1.75} /></span>
          <p className="m-0 font-semibold text-slate-900">El haber simulado aparece acá</p>
          <p className="m-0 text-sm text-slate-600">Con el alta, la versión de datos y el paso para completar la carga.</p>
        </aside>
      )}
      {result && (
        <section aria-labelledby={id('resultado')} className="quick-result" role="status">
          <div className="grid gap-0.5">
            <h3 id={id('resultado')} className="m-0 text-xs font-semibold text-slate-600">Haber inicial simulado</h3>
            <MoneyDisplay amount={result.result.haber_inicial} className="text-2xl" />
            <p className="m-0 text-xs text-slate-600">
              Alta {formatPeriodo(result.result.periodo_alta)} · datos de {formatPeriodo(result.result.version_datos)}
              {result.result.neto_estimado && <> · neto estimado <span className="whitespace-nowrap">{formatPesos(result.result.neto_estimado.neto)}</span></>}
            </p>
          </div>
          {faltan.length > 0 && (
            <div className="quick-result-aviso grid gap-1 text-sm">
              <p className="m-0 font-semibold text-slate-900">
                No cumple los requisitos: este haber es solo una referencia.
              </p>
              <ul className="m-0 grid gap-0.5 ps-5 text-slate-700">
                {faltan.map(({ requisito, detalle }) => <li key={requisito}>{requisito}: {detalle}</li>)}
              </ul>
              {disponibles.length > 0 && (
                <p className="m-0 text-slate-700">
                  Con los mismos datos: {disponibles.map((via, index) => (
                    <span key={via.prestacion}>
                      {index > 0 && ' · '}{routeLabels[via.prestacion].titulo}
                      {via.haber && <>, <span className="tabular-amount font-semibold text-slate-900">{formatPesos(via.haber)}</span></>}
                    </span>
                  ))}.
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <ShellLink to="/haber-inicial" className="next-step-link">
              Ver el resultado completo <ArrowRight aria-hidden="true" size={15} />
            </ShellLink>
            <button type="button" className={secondaryButton} onClick={() => void completeCase()}>Completar la carga</button>
          </div>
        </section>
      )}
    </div>
  )
}

/** Pantalla propia del cálculo rápido (`/calculo-rapido`). */
export function QuickCalculationPage({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={Zap} title="Cálculo rápido" vineta="abaco">
        Una simulación de un minuto con el promedio ya actualizado. Después podés completar la carga sin volver a tipear.
      </PageHeader>
      <section className="surface p-4 sm:p-6">
        <QuickCalculation idPrefix="calculo-rapido" onCalculated={onCalculated} />
      </section>
    </div>
  )
}
