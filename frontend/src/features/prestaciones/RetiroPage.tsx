import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { CaseInput, CaseSelect } from '../caso/CaseFields'
import { BenefitEvidence, BenefitMessages, submitBenefit } from './BenefitMessages'
import { IncomeBaseFields } from './IncomeBaseFields'
import { contributorLabels, emptyIncomeBase } from './incomeBase'
import { retiroDraftSchema } from './retiroDraft'

type Request = components['schemas']['RetiroInvalidezSolicitud']

const sexOptions = { mujer: 'Mujer', varon: 'Varón' }
const topeLabels = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}

function RetiroResult({ result }: { result: components['schemas']['RetiroInvalidezResultado'] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [result])

  return (
    <section className="grid min-w-0 gap-5" aria-labelledby="retiro-result">
      <div className="surface min-w-0 overflow-hidden">
        <div className="result-primary grid gap-2">
          <h2 id="retiro-result" ref={heading} tabIndex={-1} className="m-0 scroll-mt-5 text-sm font-semibold text-inherit">
            Haber del retiro por invalidez
          </h2>
          <MoneyDisplay className="result-total" amount={result.haber_inicial} />
          <p className="m-0 text-sm">
            {contributorLabels[result.condicion_aportante]} · Invalidez {formatIsoDate(result.fecha_invalidez)}
            {' · '}Alta {formatPeriodo(result.periodo_alta)} · Datos {formatPeriodo(result.version_datos)}
          </p>
        </div>
        <dl className="m-0 grid gap-4 p-4 sm:grid-cols-3 sm:p-6">
          <div><dt>Ingreso base</dt><dd className="m-0"><MoneyDisplay amount={result.ingreso_base} /></dd></div>
          <div><dt>Porcentaje aplicado</dt><dd className="m-0 font-semibold">{result.porcentaje_aplicado.replace('.', ',')} %</dd></div>
          {result.meses_computados !== undefined && (
            <div><dt>Meses computados</dt><dd className="m-0 font-semibold">{result.meses_computados}</dd></div>
          )}
          <div><dt>Haber sin topes</dt><dd className="m-0"><MoneyDisplay amount={result.haber_sin_topes} /></dd></div>
          <div><dt>Haber mínimo de referencia</dt><dd className="m-0"><MoneyDisplay amount={result.haber_minimo} /></dd></div>
          <div><dt>Haber máximo de referencia</dt><dd className="m-0"><MoneyDisplay amount={result.haber_maximo} /></dd></div>
          <div className="sm:col-span-3"><dt>Tope aplicado</dt><dd className="m-0 font-semibold">{topeLabels[result.tope_aplicado]}</dd></div>
        </dl>
      </div>
      <section className="surface grid gap-3 p-4 sm:p-6" aria-labelledby="retiro-requirements">
        <h3 id="retiro-requirements" className="surface-heading m-0">Requisitos</h3>
        <ul className="m-0 grid gap-2 ps-5 text-sm">
          {result.requisitos.map(({ requisito, cumple, detalle }, index) => (
            <li key={index}>
              <strong>{requisito} · {cumple ? 'Cumple' : 'No cumple'}</strong>
              <p className="m-0">{detalle}</p>
            </li>
          ))}
        </ul>
      </section>
      <BenefitEvidence result={result} />
    </section>
  )
}

export function RetiroPage() {
  const [details, setDetails] = useState({
    periodo_alta: '', fecha_invalidez: '', porcentaje_incapacidad: '', afiliado: { sexo: '', fecha_nacimiento: '' },
  })
  const [income, setIncome] = useState(emptyIncomeBase)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const validation = useRef<HTMLParagraphElement>(null)
  const calculation = useMutation({
    mutationFn: (body: Request) => apiClient.POST('/v1/retiro-invalidez', { body }), gcTime: 0,
  })
  const result = calculation.data?.data

  function updateDetails(key: 'periodo_alta' | 'fecha_invalidez' | 'porcentaje_incapacidad', value: string) {
    setDetails((current) => ({ ...current, [key]: value }))
  }

  function updateAffiliate(key: 'sexo' | 'fecha_nacimiento', value: string) {
    setDetails((current) => ({ ...current, afiliado: { ...current.afiliado, [key]: value } }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || calculation.isPending) return
    const parsed = retiroDraftSchema.safeParse({ details, income })
    if (!parsed.success) {
      calculation.reset()
      setErrors(Object.fromEntries(parsed.error.issues.map(({ path, message }) => [path.slice(1).join('.'), message])))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  return (
    <div className="report-print grid min-w-0 gap-6">
      <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Retiro por invalidez</h1>
      <form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate
        onSubmit={submit} aria-labelledby="retiro-form">
        <h2 id="retiro-form" className="surface-heading m-0">Datos del retiro</h2>
        {Object.keys(errors).length > 0 && (
          <p ref={validation} tabIndex={-1} className="m-0 rounded-md bg-rose-50 p-3 text-sm font-semibold text-rose-900">
            Revisá los campos marcados antes de calcular.
          </p>
        )}
        <fieldset disabled={calculation.isPending || busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-bold text-slate-700">Afiliado y fecha de invalidez</legend>
          <CaseInput id="periodo_alta" label="Período de alta" type="month" required value={details.periodo_alta}
            error={errors.periodo_alta} onChange={(value) => updateDetails('periodo_alta', value)} />
          <CaseInput id="fecha_invalidez" label="Fecha de invalidez" type="date" required value={details.fecha_invalidez}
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
        </fieldset>
        <fieldset disabled={calculation.isPending || busy} className="min-w-0">
          <legend className="sr-only">Base del cálculo</legend>
          <IncomeBaseFields value={income} onChange={(patch) => setIncome((current) => ({ ...current, ...patch }))}
            onBusy={setBusy} errors={errors} />
        </fieldset>
        <BenefitMessages error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)} />
        <button type="submit" className={submitBenefit + ' justify-self-end'} disabled={busy || calculation.isPending}>
          {calculation.isPending ? 'Calculando…' : 'Calcular retiro'}
        </button>
      </form>
      {result && <RetiroResult result={result} />}
    </div>
  )
}
