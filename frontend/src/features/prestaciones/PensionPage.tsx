import { regimeLabels } from '../caso/specialRegime'
import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { Users } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useCaseField, useMarkStage } from '../../lib/caso/caseStore'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { NextStep } from '../../components/ui/NextStep'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { ayudas } from '../caso/ayudas'
import { BenefitMessages, submitBenefit } from './BenefitMessages'
import { ContingencyRegimeFields, ContingencyRegimeSelect } from './ContingencyRegimeFields'
import {
  changeContingency, contingencyFields, initialContingencyDraft, needsSupplement, parseContingency, regimeErrors,
  regimeIssues, regularityNorm, withoutRegimeErrors, type ContingencyChange,
} from './contingencyRegime'
import { IncomeBaseFields } from './IncomeBaseFields'
import { emptyIncomeBase } from './incomeBase'
import { beneficiaryLabels, emptyBeneficiary, pensionDraftSchema, pensionExample, situationLabels, type BeneficiaryDraft } from './pensionDraft'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { PensionResult } from './PensionResult'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { OtherBenefitsField } from '../garantias/OtherBenefitsField'
import { OtrasCajasFields } from '../reciprocidad/OtrasCajasFields'
import { otrasCajasSchema, sinOtrasCajas, type OtrasCajasDraft } from '../reciprocidad/otrasCajasDraft'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type Request = components['schemas']['PensionSolicitud']

type PensionResultado = components['schemas']['PensionResultado']

/** Lo cargado de un beneficiario, en una línea, para su tarjeta compacta. */
function beneficiarySummary(person: BeneficiaryDraft) {
  const parts: string[] = []
  if (person.tipo === 'hijo') {
    parts.push(person.fecha_nacimiento ? 'Nació el ' + person.fecha_nacimiento.split('-').reverse().join('/') : 'Sin fecha de nacimiento')
    if (person.incapacitado) parts.push('con incapacidad laboral')
  }
  if (person.tipo === 'conviviente') {
    parts.push(person.anios_convivencia ? person.anios_convivencia + ' años de convivencia' : 'Sin años de convivencia')
    if (person.hijos_en_comun) parts.push('hijos en común')
  }
  if (person.zona_austral && person.zona_austral in zonasAustrales) parts.push('reside en ' + zonasAustrales[person.zona_austral as ZonaAustral])
  return parts.join(' · ') || 'Datos completos'
}

export function PensionPage() {
  // Borrador y resultado viven en el caso (DESIGN.md §3.2).
  const [dates, setDates] = useCaseField('pension.fechas', { periodo_alta: '', fecha_fallecimiento: '' })
  const [situacion, setSituacion] = useCaseField<keyof typeof situationLabels>('pension.situacion', 'jubilado')
  const [haber, setHaber] = useCaseField('pension.haber', '')
  const [sinMoratoria, setSinMoratoria] = useCaseField('pension.sin_moratoria', false)
  const [otrasPrestaciones, setOtrasPrestaciones] = useCaseField('pension.otras_prestaciones', '')
  const [income, setIncome] = useCaseField('pension.ingreso', emptyIncomeBase)
  const [regime, setRegime] = useCaseField('pension.regimen', initialContingencyDraft)
  const [otrasCajas, setOtrasCajas] = useCaseField<OtrasCajasDraft>('pension.otras_cajas', sinOtrasCajas)
  const [porcentajeAnses, setPorcentajeAnses] = useCaseField('pension.porcentaje_anses', '')
  const [beneficiarios, setBeneficiarios] = useCaseField<BeneficiaryDraft[]>('pension.beneficiarios', [{ ...emptyBeneficiary, id: 0 }])
  const [saved, setSaved] = useCaseField<PensionResultado | undefined>('pension.resultado', undefined)
  // La solicitud va con el resultado: el caso guardado conserva las dos, tal como se enviaron y llegaron.
  const [, setSolicitud] = useCaseField<Request | undefined>('pension.solicitud', undefined)
  const markStage = useMarkStage()
  const desactualizados = useResultadosDesactualizados().filter((item) => item.etapa === 'movilidad' || item.etapa === 'liquidacion')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const nextId = useRef(Math.max(0, ...beneficiarios.map(({ id }) => id)) + 1)
  // Un beneficiario a la vez (DESIGN.md §11.7): los demás quedan como tarjetas compactas con «Editar».
  const [editing, setEditing] = useState<number | null>(() => beneficiarios[beneficiarios.length - 1]?.id ?? null)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    // Con Prism, un régimen especial, un beneficiario en la zona austral o un causante que accedió sin moratoria muestran
    // el ejemplo del contrato que los trae.
    mutationFn: (body: Request) => apiClient.POST('/v1/pension', {
      body, ...(apiEnv.mode === 'mock' && pensionExample(body) ? { headers: { Prefer: `example=${pensionExample(body)}` } } : {}),
    }), gcTime: 0,
    onSuccess: ({ data }, body) => {
      if (!data) return
      setSaved(data)
      setSolicitud(body)
      markStage('haber', '/pension', data.version_datos)
    },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)
  const incomeErrors = Object.fromEntries(Object.entries(errors)
    .filter(([key]) => key.startsWith('causante.income.'))
    .map(([key, message]) => [key.slice('causante.income.'.length), message]))

  function updateBeneficiary(id: number, patch: Partial<BeneficiaryDraft>) {
    setBeneficiarios((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row))
  }

  function addBeneficiary() {
    const id = nextId.current++
    setBeneficiarios((current) => [...current, { ...emptyBeneficiary, id }])
    setEditing(id)
  }

  const changeRegime: ContingencyChange = (field, value, clear = [field]) => {
    setRegime((current) => changeContingency(current, field, value))
    setErrors((current) => withoutRegimeErrors(current, field === 'regimen' ? contingencyFields : clear))
  }

  /** La solicitud que sale de lo cargado, o qué le falta. */
  function leer(): { body: Request; errores?: undefined } | { errores: Record<string, string> } {
    const general = regime.regimen === 'general'
    const parsed = pensionDraftSchema.safeParse({
      ...dates, causante: {
        situacion, haber, income, accedio_sin_moratoria: sinMoratoria, porcentaje_anses: general ? porcentajeAnses : '',
      }, beneficiarios,
      otras_prestaciones: otrasPrestaciones,
    })
    const special = parseContingency(regime, situacion, dates.fecha_fallecimiento)
    // Las otras cajas son del causante en actividad, y no van con un régimen especial (contrato T-175).
    const cajas = otrasCajasSchema.safeParse(situacion === 'en_actividad' && general ? otrasCajas : sinOtrasCajas)
    if (parsed.success && special.success && cajas.success) return { body: { ...parsed.data, causante: { ...parsed.data.causante, ...special.data, ...cajas.data } } }
    return {
      errores: {
        ...(parsed.success ? {} : erroresPorCampo(parsed.error.issues)),
        ...(special.success ? {} : regimeIssues(special.issues)),
        ...(cajas.success ? {} : erroresPorCampo(cajas.error.issues, (path) =>
          ['causante', ...(path[0] === 'cajas' ? ['otras_cajas', ...path.slice(1)] : path)].join('.'))),
      },
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || calculation.isPending) return
    const leido = leer()
    if (leido.errores) {
      calculation.reset()
      setErrors(leido.errores)
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(leido.body)
  }

  const mesa = useMesa({
    resultado: result, claves: [dates, situacion, haber, income, sinMoratoria, porcentajeAnses, beneficiarios, otrasPrestaciones, regime, otrasCajas],
    calculando: calculation.isPending, conErrores: Object.keys(errors).length > 0 || Boolean(calculation.data?.error),
    recalcular: () => {
      const leido = busy ? { errores: {} } : leer()
      if (!leido.errores) calculation.mutate(leido.body)
      return !leido.errores
    },
  })
  const ocupado = busy || (calculation.isPending && !mesa.automatico)

  return (
    <div className="report-print grid min-w-0 gap-6">
      <PageHeader icon={Users} title="Pensión por fallecimiento" vineta="arbol">
        Quién tiene derecho, cuánto le toca a cada uno y por qué.
      </PageHeader>
      <Mesa mesa={mesa} id="pension"
        datos={[
          { rotulo: 'Falleció', valor: formatIsoDate(dates.fecha_fallecimiento) },
          { rotulo: 'Alta', valor: formatPeriodo(dates.periodo_alta) },
          situacion === 'jubilado' ? { rotulo: 'Cobraba', valor: formatPesos(haber || '0') } : { rotulo: 'Situación', valor: 'Todavía trabajaba' },
          { rotulo: 'Familiares', valor: String(beneficiarios.length) },
          regime.regimen !== 'general' && { rotulo: 'Régimen', valor: regimeLabels[regime.regimen] },
        ]}
        lectura={result && { rotulo: 'Entre todos', valor: formatPesos(result.total_pensiones) }}
        formulario={<form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate
        onSubmit={submit} aria-labelledby="pension-form">
        <h2 id="pension-form" className="surface-heading m-0">Datos de la pensión</h2>
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={validation} errors={errors} title={'Revisá estos campos antes de calcular'} />
        )}
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
          <legend className="mb-3 text-sm font-bold text-slate-700">Causante y fechas</legend>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <CaseInput id="periodo_alta" label="Período de alta" type="month" required value={dates.periodo_alta} ayuda={ayudas.periodoAlta}
              error={errors.periodo_alta} onChange={(periodo_alta) => setDates((current) => ({ ...current, periodo_alta }))} />
            <CaseInput id="fecha_fallecimiento" label="Fecha de fallecimiento" type="date" required value={dates.fecha_fallecimiento} ayuda={ayudas.fechaFallecimiento}
              error={errors.fecha_fallecimiento} onChange={(fecha_fallecimiento) => setDates((current) => ({ ...current, fecha_fallecimiento }))} />
            <CaseSelect<keyof typeof situationLabels> id="situacion" label="Situación del causante" required options={situationLabels} value={situacion}
              onChange={setSituacion} />
            <ContingencyRegimeSelect contingency={situacion} value={regime.regimen} onChange={changeRegime} />
            {situacion === 'jubilado' && (
              <>
                <CaseInput id="haber" label="Haber al fallecimiento" inputMode="decimal" required
                  hint={regime.regimen === 'general' ? undefined
                    : needsSupplement(regime.regimen) ? 'Sin el suplemento del régimen, que se carga aparte, ni la deducción del art. 9.'
                      : 'El haber completo o, si el recibo lo separa, sin el suplemento del régimen.'}
                  value={haber} error={errors['causante.haber']} onChange={setHaber} />
                <div className="grid min-w-0 content-start gap-1 sm:col-span-2">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={sinMoratoria}
                      aria-describedby="sin-moratoria-hint" onChange={(event) => setSinMoratoria(event.target.checked)} />
                    Accedió a la jubilación sin moratoria
                  </label>
                  <p id="sin-moratoria-hint" className="m-0 text-sm text-slate-600">
                    Sin las Leyes 24.476, 25.994, 26.970 ni 27.705. Así tenía el suplemento del 82 % del SMVM, que la pensión conserva.
                  </p>
                </div>
              </>
            )}
          </div>
          <ContingencyRegimeFields contingency={situacion} draft={regime} errors={regimeErrors(errors)} onChange={changeRegime} />
          {situacion === 'en_actividad' && (
            <IncomeBaseFields value={income} onChange={(patch) => setIncome((current) => ({ ...current, ...patch }))}
              onBusy={setBusy} errors={incomeErrors}
              regularidad={regime.regimen !== 'general' && regime.en_funciones === 'si' ? regularityNorm[regime.regimen] : undefined} />
          )}
          {situacion === 'en_actividad' && regime.regimen === 'general' && (
            <OtrasCajasFields value={otrasCajas} onChange={setOtrasCajas} errors={errors} prefijo="causante." />
          )}
          {situacion === 'jubilado' && regime.regimen === 'general' && (
            <CaseInput id="causante.porcentaje_anses" label="Parte que pagaba ANSES (%, opcional)" inputMode="decimal"
              hint="Solo si cobraba una jubilación en proporción con la caja de una profesión: el porcentaje de la resolución. Entonces el haber es lo que pagaba ANSES."
              value={porcentajeAnses} error={errors['causante.porcentaje_anses']} onChange={setPorcentajeAnses} />
          )}
        </fieldset>
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
          <legend className="mb-3 text-sm font-bold text-slate-700">Beneficiarios</legend>
          {errors.beneficiarios && <p className="m-0 text-sm font-semibold text-rose-900">{errors.beneficiarios}</p>}
          {beneficiarios.map((person, index) => {
            const path = 'beneficiarios.' + index + '.'
            const withErrors = Object.keys(errors).some((key) => key.startsWith(path))
            if (person.id !== editing && !withErrors && beneficiarios.length > 1) {
              return (
                <div key={person.id} className="beneficiario-tarjeta" role="group" aria-label={'Beneficiario ' + (index + 1)}>
                  <div className="grid min-w-0 gap-0.5">
                    <span className="beneficiario-titulo">
                      {person.etiqueta.trim() || 'Beneficiario ' + (index + 1)} · {beneficiaryLabels[person.tipo]}
                    </span>
                    <span className="beneficiario-detalle">{beneficiarySummary(person)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="beneficiario-accion" onClick={() => setEditing(person.id)}>
                      Editar<span className="sr-only"> el beneficiario {index + 1}</span>
                    </button>
                    <button type="button" className="beneficiario-accion"
                      onClick={() => setBeneficiarios((current) => current.filter(({ id }) => id !== person.id))}>
                      Quitar beneficiario {index + 1}
                    </button>
                  </div>
                </div>
              )
            }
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
                        <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={person.incapacitado}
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
                        <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={person.hijos_en_comun}
                          onChange={(event) => updateBeneficiary(person.id, { hijos_en_comun: event.target.checked })} />
                        Hijos reconocidos en común
                      </label>
                    </>
                  )}
                  <CaseSelect<ZonaAustral | ''> id={'zona-' + person.id} label="Zona austral" options={zonasAustrales}
                    emptyLabel="No reside en la zona austral" value={(person.zona_austral as ZonaAustral) || ''}
                    error={errors[path + 'zona_austral']}
                    hint="Si reside en la zona, su parte suma la bonificación (hoy, el 40 %). Iusia no verifica la residencia."
                    onChange={(zona_austral) => updateBeneficiary(person.id, { zona_austral })} />
                </div>
                <button type="button" className={secondaryButton + ' justify-self-start'}
                  onClick={() => setBeneficiarios((current) => current.filter(({ id }) => id !== person.id))}
                >Quitar beneficiario {index + 1}</button>
              </fieldset>
            )
          })}
          <button type="button" data-guia="sumar-beneficiario" className={secondaryButton + ' justify-self-start'} disabled={beneficiarios.length >= 20}
            onClick={addBeneficiary}>Agregar beneficiario</button>
          {beneficiarios.length >= 20 && <p className="m-0 text-sm text-slate-700">Alcanzaste el máximo de 20 beneficiarios.</p>}
        </fieldset>
        <OtherBenefitsField disabled={ocupado} value={otrasPrestaciones}
          error={errors.otras_prestaciones} onChange={setOtrasPrestaciones}
          label="Otras prestaciones del beneficiario con derecho (opcional)"
          hint="Solo si un único beneficiario tiene derecho: por ejemplo, su jubilación propia. Cuenta solo para el bono previsional. Con dos o más beneficiarios con derecho, no se puede usar." />
        <BenefitMessages error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          nombres={{ periodo_alta: 'Período de alta', fecha_fallecimiento: 'Fecha de fallecimiento', 'causante.haber': 'Haber al fallecimiento' }}
          puedeCorregir={['periodo_alta', 'fecha_fallecimiento', 'causante.haber', 'causante.ingreso_base', 'causante.remuneraciones', 'causante.condicion_aportante', 'beneficiarios', 'otras_prestaciones', 'causante.meses_anses', 'causante.otras_cajas', 'causante.porcentaje_anses']}
          // La base del causante en actividad vive en su propio bloque del formulario.
          onCorregir={(campo, problema) => setErrors({ [campo.replace(/^causante\.(?=ingreso_base|remuneraciones|condicion_aportante)/, 'causante.income.')]: problema })} />
        <button type="submit" className={submitBenefit + ' justify-self-end'} disabled={busy || calculation.isPending}>
          {calculation.isPending ? 'Calculando…' : 'Calcular pensión'}
        </button>
      </form>}>
      {result && (
        <>
          <AvisoResultadosDesactualizados items={desactualizados} rutaActual="/pension" />
          <PensionResult result={result} focusResult={!calculation.isIdle && !mesa.automatico} siguiente={result.regimen_especial ? (
            <p className="next-step no-print m-0 text-sm text-slate-700">
              Iusia todavía no proyecta la movilidad de una pensión de un régimen especial: sigue a una parte de la remuneración
              del cargo, y hoy solo se puede mover el haber entero.
            </p>
          ) : (
            <NextStep to="/movilidad" label="Proyectar con movilidad"
              state={{ versionDatos: result.version_datos, haber: result.haber_base, periodo_base: result.periodo_alta, origen: 'haber base de la pensión' }}
              hint="Siguiente paso: actualizar el haber base, del que salen las partes de cada beneficiario." />
          )} />
        </>
      )}
      </Mesa>
    </div>
  )
}
