import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { BenefitMessages, submitBenefit } from './BenefitMessages'
import { IncomeBaseFields } from './IncomeBaseFields'
import { emptyIncomeBase } from './incomeBase'
import { beneficiaryLabels, emptyBeneficiary, pensionDraftSchema, situationLabels, type BeneficiaryDraft } from './pensionDraft'
import { PensionResult } from './PensionResult'

type Request = components['schemas']['PensionSolicitud']

export function PensionPage() {
  const [dates, setDates] = useState({ periodo_alta: '', fecha_fallecimiento: '' })
  const [situacion, setSituacion] = useState<keyof typeof situationLabels>('jubilado')
  const [haber, setHaber] = useState('')
  const [income, setIncome] = useState(emptyIncomeBase)
  const [beneficiarios, setBeneficiarios] = useState<BeneficiaryDraft[]>([{ ...emptyBeneficiary, id: 0 }])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const nextId = useRef(1)
  const validation = useRef<HTMLParagraphElement>(null)
  const calculation = useMutation({
    mutationFn: (body: Request) => apiClient.POST('/v1/pension', { body }), gcTime: 0,
  })
  const result = calculation.data?.data
  const incomeErrors = Object.fromEntries(Object.entries(errors)
    .filter(([key]) => key.startsWith('causante.income.'))
    .map(([key, message]) => [key.slice('causante.income.'.length), message]))

  function updateBeneficiary(id: number, patch: Partial<BeneficiaryDraft>) {
    setBeneficiarios((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row))
  }

  function addBeneficiary() {
    const id = nextId.current++
    setBeneficiarios((current) => [...current, { ...emptyBeneficiary, id }])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || calculation.isPending) return
    const parsed = pensionDraftSchema.safeParse({ ...dates, causante: { situacion, haber, income }, beneficiarios })
    if (!parsed.success) {
      calculation.reset()
      setErrors(Object.fromEntries(parsed.error.issues.map(({ path, message }) => [path.join('.'), message])))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  return (
    <div className="report-print grid min-w-0 gap-6">
      <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Pensión por fallecimiento</h1>
      <form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate
        onSubmit={submit} aria-labelledby="pension-form">
        <h2 id="pension-form" className="surface-heading m-0">Datos de la pensión</h2>
        {Object.keys(errors).length > 0 && (
          <p ref={validation} tabIndex={-1} className="m-0 rounded-md bg-rose-50 p-3 text-sm font-semibold text-rose-900">
            Revisá los campos marcados antes de calcular.
          </p>
        )}
        <fieldset disabled={calculation.isPending || busy} className="grid min-w-0 gap-4">
          <legend className="mb-3 text-sm font-bold text-slate-700">Causante y fechas</legend>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <CaseInput id="periodo_alta" label="Período de alta" type="month" required value={dates.periodo_alta}
              error={errors.periodo_alta} onChange={(periodo_alta) => setDates((current) => ({ ...current, periodo_alta }))} />
            <CaseInput id="fecha_fallecimiento" label="Fecha de fallecimiento" type="date" required value={dates.fecha_fallecimiento}
              error={errors.fecha_fallecimiento} onChange={(fecha_fallecimiento) => setDates((current) => ({ ...current, fecha_fallecimiento }))} />
            <CaseSelect<keyof typeof situationLabels> id="situacion" label="Situación del causante" required options={situationLabels} value={situacion}
              onChange={setSituacion} />
            {situacion === 'jubilado' && (
              <CaseInput id="haber" label="Haber al fallecimiento" inputMode="decimal" required
                value={haber} error={errors['causante.haber']} onChange={setHaber} />
            )}
          </div>
          {situacion === 'en_actividad' && (
            <IncomeBaseFields value={income} onChange={(patch) => setIncome((current) => ({ ...current, ...patch }))}
              onBusy={setBusy} errors={incomeErrors} />
          )}
        </fieldset>
        <fieldset disabled={calculation.isPending || busy} className="grid min-w-0 gap-4">
          <legend className="mb-3 text-sm font-bold text-slate-700">Beneficiarios</legend>
          {errors.beneficiarios && <p className="m-0 text-sm font-semibold text-rose-900">{errors.beneficiarios}</p>}
          {beneficiarios.map((person, index) => {
            const path = 'beneficiarios.' + index + '.'
            return (
              <fieldset key={person.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3">
                <legend className="px-1 text-sm font-bold text-slate-700">Beneficiario {index + 1}</legend>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <CaseSelect id={'tipo-' + person.id} label="Vínculo" required options={beneficiaryLabels} value={person.tipo}
                    onChange={(tipo) => updateBeneficiary(person.id, { tipo })} />
                  <CaseInput id={'etiqueta-' + person.id} label="Identificador (opcional)" hint="Por ejemplo, Hijo 1."
                    value={person.etiqueta} error={errors[path + 'etiqueta']}
                    onChange={(etiqueta) => updateBeneficiary(person.id, { etiqueta })} />
                  {person.tipo === 'hijo' && (
                    <>
                      <CaseInput id={'nacimiento-' + person.id} label="Fecha de nacimiento" type="date" required
                        value={person.fecha_nacimiento} error={errors[path + 'fecha_nacimiento']}
                        onChange={(fecha_nacimiento) => updateBeneficiary(person.id, { fecha_nacimiento })} />
                      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                        <input type="checkbox" className="size-5 shrink-0 accent-teal-900" checked={person.incapacitado}
                          onChange={(event) => updateBeneficiary(person.id, { incapacitado: event.target.checked })} />
                        Incapacidad laboral al fallecimiento
                      </label>
                    </>
                  )}
                  {person.tipo === 'conviviente' && (
                    <>
                      <CaseInput id={'convivencia-' + person.id} label="Años de convivencia" inputMode="numeric" required
                        value={person.anios_convivencia} error={errors[path + 'anios_convivencia']}
                        onChange={(anios_convivencia) => updateBeneficiary(person.id, { anios_convivencia })} />
                      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                        <input type="checkbox" className="size-5 shrink-0 accent-teal-900" checked={person.hijos_en_comun}
                          onChange={(event) => updateBeneficiary(person.id, { hijos_en_comun: event.target.checked })} />
                        Hijos reconocidos en común
                      </label>
                    </>
                  )}
                </div>
                <button type="button" className={secondaryButton + ' justify-self-start'}
                  onClick={() => setBeneficiarios((current) => current.filter(({ id }) => id !== person.id))}
                >Quitar beneficiario {index + 1}</button>
              </fieldset>
            )
          })}
          <button type="button" className={secondaryButton + ' justify-self-start'} disabled={beneficiarios.length >= 20}
            onClick={addBeneficiary}>Agregar beneficiario</button>
          {beneficiarios.length >= 20 && <p className="m-0 text-sm text-slate-700">Alcanzaste el máximo de 20 beneficiarios.</p>}
        </fieldset>
        <BenefitMessages error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)} />
        <button type="submit" className={submitBenefit + ' justify-self-end'} disabled={busy || calculation.isPending}>
          {calculation.isPending ? 'Calculando…' : 'Calcular pensión'}
        </button>
      </form>
      {result && <PensionResult result={result} />}
    </div>
  )
}
