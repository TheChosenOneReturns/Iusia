import { regimeLabels } from '../caso/specialRegime'
import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { HeartPulse } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, ListChecks, XCircle } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { ayudas } from '../caso/ayudas'
import { RegimeSection } from '../caso/RegimeSection'
import { regimeText } from '../caso/specialRegime'
import { regimenDelResultado } from '../movilidad/regimenMovil'
import { BenefitEvidence, BenefitMessages, submitBenefit } from './BenefitMessages'
import { ReclamosPosibles } from '../reclamos/ReclamosPosibles'
import { ContingencyRegimeFields, ContingencyRegimeSelect } from './ContingencyRegimeFields'
import {
  changeContingency, contingencyFields, initialContingencyDraft, parseContingency, regimeErrors, regimeIssues,
  regularityNorm, retirementRegimeDetails, withoutRegimeErrors, type ContingencyChange,
} from './contingencyRegime'
import { IncomeBaseFields } from './IncomeBaseFields'
import { contributorLabels, emptyIncomeBase } from './incomeBase'
import { retiroDraftSchema, retiroExample } from './retiroDraft'
import { Reparto } from '../../components/ui/Reparto'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { FormSteps } from '../../components/ui/FormSteps'
import { firstStepWithErrors } from '../../lib/formSteps'
import { useCaseField, useMarkStage } from '../../lib/caso/caseStore'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { NextStep } from '../../components/ui/NextStep'
import { hasMonthlyPayment, monthlyConcepts } from '../garantias/guarantees'
import { MonthlyPayment } from '../garantias/MonthlyPayment'
import { OtherBenefitsField } from '../garantias/OtherBenefitsField'
import { ZonaAustralField } from '../garantias/ZonaAustralField'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { OtrasCajasFields } from '../reciprocidad/OtrasCajasFields'
import { otrasCajasSchema, sinOtrasCajas, type OtrasCajasDraft } from '../reciprocidad/otrasCajasDraft'
import { CajasSection } from '../reciprocidad/CajasSection'
import { notaDelImporte, otorgaOtraCaja } from '../reciprocidad/reciprocidad'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type Request = components['schemas']['RetiroInvalidezSolicitud']

const sexOptions = { mujer: 'Mujer', varon: 'Varón' }
const topeLabels = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}

/** `siguiente` va justo debajo del veredicto (el paso que sigue, como en el haber inicial); la entrega no lo pasa. */
export function RetiroResult({ result, focusResult, siguiente }: {
  result: components['schemas']['RetiroInvalidezResultado']
  focusResult: boolean
  siguiente?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (focusResult) heading.current?.focus() }, [result, focusResult])

  const anchorItems = [
    { id: 'retiro-veredicto', label: 'Veredicto' },
    ...(hasMonthlyPayment(result) ? [{ id: 'retiro-cobro-section', label: 'Cobro del mes' }] : []),
    ...(result.regimen_especial ? [{ id: 'retiro-regimen-sec', label: 'Régimen especial' }] : []),
    ...(result.reciprocidad ? [{ id: 'retiro-cajas', label: 'Otras cajas', count: result.reciprocidad.cajas.length }] : []),
    { id: 'retiro-requirements', label: 'Requisitos', count: result.requisitos.length },
    ...(result.advertencias.length > 0
      ? [{ id: 'benefit-warnings', label: 'Advertencias', count: result.advertencias.length }]
      : []),
    ...(result.criterios_judiciales?.length
      ? [{ id: 'retiro-reclamos-section', label: 'Reclamos', count: result.criterios_judiciales.length }]
      : []),
    { id: 'benefit-trace', label: 'Trazabilidad', count: result.trazabilidad.length },
  ]

  return (
    <section className="grid min-w-0 gap-5" aria-labelledby="retiro-result">
      <ConstanciaImpresa etapas={['retiro_invalidez']} />
      <div id="retiro-veredicto" className="surface min-w-0 overflow-hidden scroll-mt-16">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="retiro-result" ref={heading} tabIndex={-1} className="m-0 scroll-mt-5 text-sm font-semibold text-white/90">
              Haber del retiro por invalidez
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">{contributorLabels[result.condicion_aportante]}</StatusPill>
              <StatusPill tone="ink">{topeLabels[result.tope_aplicado]}</StatusPill>
            </div>
          </div>
          <VerdictAmount amount={result.haber_inicial} source={result} seal={`Datos de ${formatPeriodo(result.version_datos)}`} />
          {result.tope_aplicado === 'ninguno' && Number(result.haber_inicial) < Number(result.ingreso_base) && (
            <Reparto rotulo="Qué parte del ingreso base cubre" entero={result.ingreso_base} pie={`La barra entera es el ingreso base: ${formatPesos(result.ingreso_base)}.`}
              partes={[{
                id: 'retiro', nombre: 'Lo que paga', valor: result.haber_inicial, tono: 'oro', paso: pasoDelImporte(result.trazabilidad, result.haber_inicial),
                nota: `El ${result.porcentaje_aplicado.replace('.', ',')} % del ingreso base`,
              }]} />
          )}
          {notaDelImporte(result.reciprocidad) && <p className="m-0 text-sm font-semibold text-white">{notaDelImporte(result.reciprocidad)}</p>}
          {otorgaOtraCaja(result.reciprocidad) && (
            <p className="m-0 text-sm text-white"><strong>Importe de referencia.</strong> El retiro lo otorga otra caja, con su propia ley.</p>
          )}
          <VerFundamento titulo="Haber del retiro" importe={result.haber_inicial} paso={pasoDelImporte(result.trazabilidad, result.haber_inicial)}
            nota={result.requisitos.some(({ cumple }) => !cumple) ? 'Importe de referencia: faltan requisitos de la prestación. No confirma el cobro.' : undefined}
            periodo={`Alta en ${formatPeriodo(result.periodo_alta)}`} versionDatos={result.version_datos} criterios={result.criterios}
            pasos={result.trazabilidad.length} onVerPasos={() => document.getElementById('benefit-trace')?.scrollIntoView?.({ block: 'start' })} />
          <p className="m-0 text-sm text-white/85">
            Invalidez <time dateTime={result.fecha_invalidez} className="tabular-amount">{formatIsoDate(result.fecha_invalidez)}</time>
            {' · '}Alta <time dateTime={result.periodo_alta} className="tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
            {' · '}Datos <time dateTime={result.version_datos} className="tabular-amount">{formatPeriodo(result.version_datos)}</time>
          </p>
        </div>

        <dl className="verdict-kpis m-0 sm:grid-cols-2 lg:grid-cols-3">
          <div className="verdict-kpi is-official">
            <dt className="text-xs font-medium text-slate-600">Ingreso base</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.ingreso_base} /></dd>
          </div>
          <div className="verdict-kpi is-official">
            <dt className="text-xs font-medium text-slate-600">Porcentaje aplicado</dt>
            <dd className="m-0 text-lg font-semibold tabular-amount text-slate-950">
              {result.porcentaje_aplicado.replace('.', ',')} %
            </dd>
          </div>
          {result.meses_computados !== undefined && (
            <div className="verdict-kpi">
              <dt className="text-xs font-medium text-slate-600">Meses computados</dt>
              <dd className="m-0 text-lg font-semibold tabular-amount text-slate-950">{result.meses_computados}</dd>
            </div>
          )}
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Haber sin topes</dt>
            <dd className="m-0 text-base"><MoneyDisplay amount={result.haber_sin_topes} weight="medium" /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Haber mínimo de referencia</dt>
            <dd className="m-0 text-base"><MoneyDisplay amount={result.haber_minimo} weight="normal" /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Haber máximo de referencia</dt>
            <dd className="m-0 text-base"><MoneyDisplay amount={result.haber_maximo} weight="normal" /></dd>
          </div>
          {result.total_mensual !== undefined && (
            <div className="verdict-kpi is-official">
              <dt className="text-xs font-medium text-slate-600">Cobro del mes de alta, {monthlyConcepts(result)}</dt>
              <dd className="m-0 text-lg"><a href="#retiro-cobro-section"><MoneyDisplay amount={result.total_mensual} /></a></dd>
            </div>
          )}
        </dl>
      </div>

      {siguiente}

      <SectionAnchorNav items={anchorItems} />

      <MonthlyPayment id="retiro-cobro" periodo={result.periodo_alta} guarantees={result}
        base={{ label: 'Haber del retiro', amount: result.haber_inicial }}
        caption="Haber del retiro, suplemento del 82 % del SMVM, bonificación por zona austral y bono previsional del mes de alta" />

      {result.regimen_especial && (
        <RegimeSection id="retiro-regimen" as="h3" regimen={result.regimen_especial.regimen}
          pill={regimeText(result.regimen_especial.porcentaje, 'percent') + ' móvil'}
          titulo={result.regimen_especial.titulo_ejecucion} details={retirementRegimeDetails(result.regimen_especial)}
          nota={result.regimen_especial.suplemento === '0.00' ? 'El haber general ya alcanza el importe del régimen especial.' : undefined} />
      )}

      {result.reciprocidad && (
        <div id="retiro-cajas" className="surface min-w-0 scroll-mt-16"><CajasSection reciprocidad={result.reciprocidad} /></div>
      )}

      <section className="surface grid gap-3.5 p-4 sm:p-6 scroll-mt-16" aria-labelledby="retiro-requirements">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><ListChecks aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h3 id="retiro-requirements" className="surface-heading m-0">Requisitos</h3>
        </div>
        <ul className="m-0 grid gap-2.5 list-none p-0 text-sm">
          {result.requisitos.map(({ requisito, cumple, detalle }, index) => (
            <li key={index} className="grid gap-1 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold text-slate-900">{requisito}</strong>
                <StatusPill tone={cumple ? 'positive' : 'danger'} icon={cumple ? CheckCircle2 : XCircle}>
                  {cumple ? 'Cumple' : 'No cumple'}
                </StatusPill>
              </div>
              <p className="m-0 text-slate-700">{detalle}</p>
            </li>
          ))}
        </ul>
      </section>

      <ReclamosPosibles criterios={result.criterios_judiciales} id="retiro-reclamos" />

      <BenefitEvidence result={result} />
    </section>
  )
}

type RetiroResultado = components['schemas']['RetiroInvalidezResultado']

/** Los campos del primer paso; el resto (ingreso base, remuneraciones, concurrencia) va en el segundo. */
const retiroStepOf = (field: string) =>
  /^(periodo_alta|fecha_invalidez|porcentaje_incapacidad|afiliado)(\.|$)/.test(field) ? 0 : 1

export function RetiroPage() {
  // Borrador y resultado viven en el caso (DESIGN.md §3.2).
  const [details, setDetails] = useCaseField('retiro.datos', {
    periodo_alta: '', fecha_invalidez: '', porcentaje_incapacidad: '', afiliado: { sexo: '', fecha_nacimiento: '' },
    otras_prestaciones: '', zona_austral: '',
  })
  const [income, setIncome] = useCaseField('retiro.ingreso', emptyIncomeBase)
  const [regime, setRegime] = useCaseField('retiro.regimen', initialContingencyDraft)
  const [otrasCajas, setOtrasCajas] = useCaseField<OtrasCajasDraft>('retiro.otras_cajas', sinOtrasCajas)
  const [saved, setSaved] = useCaseField<RetiroResultado | undefined>('retiro.resultado', undefined)
  // La solicitud va con el resultado: el caso guardado conserva las dos, tal como se enviaron y llegaron.
  const [, setSolicitud] = useCaseField<Request | undefined>('retiro.solicitud', undefined)
  const markStage = useMarkStage()
  const desactualizados = useResultadosDesactualizados().filter((item) => item.etapa === 'movilidad' || item.etapa === 'liquidacion')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  // Dos pasos (DESIGN.md §11.7): el afiliado y la invalidez, y después el ingreso base.
  const [step, setStep] = useCaseField('retiro.paso', 0)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    // Con Prism, un régimen especial, la zona austral u otras prestaciones muestran el ejemplo del contrato que los trae.
    mutationFn: (body: Request) => apiClient.POST('/v1/retiro-invalidez', {
      body, ...(apiEnv.mode === 'mock' && retiroExample(body) ? { headers: { Prefer: `example=${retiroExample(body)}` } } : {}),
    }), gcTime: 0,
    onSuccess: ({ data }, body) => {
      if (!data) return
      setSaved(data)
      setSolicitud(body)
      markStage('haber', '/retiro-invalidez', data.version_datos)
    },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)

  function updateDetails(key: 'periodo_alta' | 'fecha_invalidez' | 'porcentaje_incapacidad' | 'otras_prestaciones' | 'zona_austral', value: string) {
    setDetails((current) => ({ ...current, [key]: value }))
  }

  function updateAffiliate(key: 'sexo' | 'fecha_nacimiento', value: string) {
    setDetails((current) => ({ ...current, afiliado: { ...current.afiliado, [key]: value } }))
  }

  const changeRegime: ContingencyChange = (field, value, clear = [field]) => {
    setRegime((current) => changeContingency(current, field, value))
    setErrors((current) => withoutRegimeErrors(current, field === 'regimen' ? contingencyFields : clear))
  }

  /** La solicitud que sale de lo cargado, y qué le falta. */
  function leer(): { body?: Request; all: Record<string, string> } {
    const parsed = retiroDraftSchema.safeParse({ details, income })
    const special = parseContingency(regime, 'retiro', details.fecha_invalidez)
    const cajas = otrasCajasSchema.safeParse(otrasCajas)
    const all = {
      ...(parsed.success ? {} : erroresPorCampo(parsed.error.issues, (path) => path.slice(1).join('.'))),
      ...(special.success ? {} : regimeIssues(special.issues)),
      ...(cajas.success ? {} : erroresPorCampo(cajas.error.issues, (path) =>
        (path[0] === 'cajas' ? ['otras_cajas', ...path.slice(1)] : path).join('.'))),
    }
    return { all, body: parsed.success && special.success && cajas.success ? { ...parsed.data, ...special.data, ...cajas.data } : undefined }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || calculation.isPending) return
    const { all, body } = leer()
    // En el primer paso se validan solo sus campos; al calcular, todo, y se vuelve al primer paso con errores.
    const pending = step === 0 ? Object.fromEntries(Object.entries(all).filter(([field]) => retiroStepOf(field) === 0)) : all
    if (Object.keys(pending).length > 0) {
      calculation.reset()
      setErrors(pending)
      setStep(Math.min(step, firstStepWithErrors(pending, retiroStepOf)))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    if (step === 0) {
      setStep(1)
      return
    }
    if (body) calculation.mutate(body)
  }

  const mesa = useMesa({
    resultado: result, claves: [details, income, regime, otrasCajas], calculando: calculation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(calculation.data?.error),
    recalcular: () => {
      const { body } = busy ? {} : leer()
      if (body) calculation.mutate(body)
      return Boolean(body)
    },
  })
  const ocupado = busy || (calculation.isPending && !mesa.automatico)

  return (
    <div className="report-print grid min-w-0 gap-6">
      <PageHeader icon={HeartPulse} title="Retiro por invalidez" vineta="faro">
        El haber según los sueldos de los últimos 60 meses y los aportes de la persona (Ley 24.241 art. 97).
      </PageHeader>

      <Mesa mesa={mesa} id="retiro"
        datos={[
          { rotulo: 'Alta', valor: formatPeriodo(details.periodo_alta) },
          { rotulo: 'Invalidez', valor: formatIsoDate(details.fecha_invalidez) },
          { rotulo: 'Incapacidad', valor: `${details.porcentaje_incapacidad} %` },
          income.mode === 'simulacion' ? { rotulo: 'Ingreso base', valor: formatPesos(income.ingreso_base || '0') } : { rotulo: 'Sueldos', valor: contar(income.remuneraciones.length, 'mes', 'meses') },
          regime.regimen !== 'general' && { rotulo: 'Régimen', valor: regimeLabels[regime.regimen] },
        ]}
        lectura={result && { rotulo: 'Haber del retiro', valor: formatPesos(result.haber_inicial) }}
        formulario={<form
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
        method="post"
        noValidate
        onSubmit={submit}
        aria-labelledby="retiro-form"
      >
        <h2 id="retiro-form" className="surface-heading m-0">Datos del retiro</h2>
        <FormSteps label="Pasos del retiro" labels={['Afiliado e invalidez', 'Ingreso base']} current={step} />
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={validation} errors={errors} title={'Revisá estos campos antes de calcular'} />
        )}
        {step === 0 && <fieldset disabled={ocupado} className="paso-panel grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-bold text-slate-700">Afiliado y fecha de invalidez</legend>
          <CaseInput id="periodo_alta" label="Período de alta" type="month" required value={details.periodo_alta} ayuda={ayudas.periodoAlta}
            error={errors.periodo_alta} onChange={(value) => updateDetails('periodo_alta', value)} />
          <CaseInput id="fecha_invalidez" label="Fecha de invalidez" type="date" required value={details.fecha_invalidez} ayuda={ayudas.fechaInvalidez}
            error={errors.fecha_invalidez} onChange={(value) => updateDetails('fecha_invalidez', value)} />
          <CaseSelect id="sexo" label="Sexo a efectos del régimen" options={sexOptions} emptyLabel="Seleccioná una opción"
            required value={details.afiliado.sexo} error={errors['afiliado.sexo']}
            onChange={(value) => updateAffiliate('sexo', value)} />
          <CaseInput id="fecha_nacimiento" label="Fecha de nacimiento" type="date" required value={details.afiliado.fecha_nacimiento}
            error={errors['afiliado.fecha_nacimiento']}
            onChange={(value) => updateAffiliate('fecha_nacimiento', value)} />
          <CaseInput id="porcentaje_incapacidad" label="Incapacidad dictaminada (%)" inputMode="decimal" required
            value={details.porcentaje_incapacidad} error={errors.porcentaje_incapacidad}
            onChange={(value) => updateDetails('porcentaje_incapacidad', value)} />
          <ContingencyRegimeSelect contingency="retiro" value={regime.regimen} onChange={changeRegime} />
        </fieldset>}
        {step === 1 && <div className="paso-panel grid min-w-0 gap-5">
        {regime.regimen !== 'general' && (
          <fieldset disabled={ocupado} className="min-w-0">
            <legend className="sr-only">Régimen especial</legend>
            <ContingencyRegimeFields contingency="retiro" draft={regime} errors={regimeErrors(errors)} onChange={changeRegime} />
          </fieldset>
        )}
        <fieldset disabled={ocupado} className="min-w-0">
          <legend className="sr-only">Base del cálculo</legend>
          <IncomeBaseFields value={income} onChange={(patch) => setIncome((current) => ({ ...current, ...patch }))}
            onBusy={setBusy} errors={errors}
            regularidad={regime.regimen !== 'general' && regime.en_funciones === 'si' ? regularityNorm[regime.regimen] : undefined} />
        </fieldset>
        {/* Un borrador guardado antes de T-53 no tiene el campo. */}
        <OtherBenefitsField disabled={ocupado} value={details.otras_prestaciones ?? ''}
          error={errors.otras_prestaciones} onChange={(value) => updateDetails('otras_prestaciones', value)} />
        {regime.regimen === 'general' && (
          <fieldset disabled={ocupado} className="min-w-0">
            <legend className="sr-only">Aportes en otra caja</legend>
            <OtrasCajasFields value={otrasCajas} onChange={setOtrasCajas} errors={errors} />
          </fieldset>
        )}
        {/* Zona austral (T-76). Un borrador guardado antes no tiene el campo. */}
        <ZonaAustralField id="retiro-zona-austral" disabled={ocupado} value={details.zona_austral ?? ''}
          error={errors.zona_austral} onChange={(value) => updateDetails('zona_austral', value)}
          hint="Suma la bonificación por zona austral (hoy, el 40 %) al cobro del mes. La ley nombra jubilaciones y pensiones: aplicarla al retiro es un criterio que el resultado advierte. Iusia no verifica la residencia." />
        <BenefitMessages error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          nombres={{ periodo_alta: 'Período de alta', fecha_invalidez: 'Fecha de invalidez' }}
          puedeCorregir={['periodo_alta', 'fecha_invalidez', 'afiliado', 'porcentaje_incapacidad', 'condicion_aportante', 'ingreso_base', 'remuneraciones', 'otras_prestaciones', 'zona_austral', 'meses_anses', 'otras_cajas']}
          onCorregir={(campo, problema) => {
            setStep(retiroStepOf(campo))
            setErrors({ [campo]: problema })
          }} />
        </div>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {step === 1 && (
            <button type="button" className={secondaryButton + ' me-auto'} disabled={busy || calculation.isPending}
              onClick={() => { setErrors({}); setStep(0) }}>
              Atrás
            </button>
          )}
          <button type="submit" className={submitBenefit} disabled={busy || calculation.isPending}>
            {step === 0 ? 'Continuar' : calculation.isPending ? 'Calculando…' : 'Calcular retiro'}
          </button>
        </div>
      </form>}>
      {result && (
        <>
          <AvisoResultadosDesactualizados items={desactualizados} rutaActual="/retiro-invalidez" />
          <RetiroResult result={result} focusResult={!calculation.isIdle && !mesa.automatico} siguiente={
            <NextStep to="/movilidad" label="Proyectar con movilidad"
              state={{ versionDatos: result.version_datos, haber: result.haber_inicial, periodo_base: result.periodo_alta, origen: 'haber del retiro', ...(result.bonificacion_zona_austral?.zona ? { zona_austral: result.bonificacion_zona_austral.zona } : {}), regimen_especial: regimenDelResultado(result) }}
              hint={result.regimen_especial
                ? 'Siguiente paso: actualizar este haber con la movilidad de su régimen, que pide la remuneración del cargo de cada mes.'
                : 'Siguiente paso: actualizar este haber hasta hoy o hasta la fecha de una sentencia.'} />
          } />
        </>
      )}
      </Mesa>
    </div>
  )
}
