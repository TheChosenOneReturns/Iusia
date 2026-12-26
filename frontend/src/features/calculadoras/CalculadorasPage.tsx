import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { pasoDelImporte } from '../../lib/fundamento'
import { useMutation } from '@tanstack/react-query'
import { Calculator } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { apiClient, apiEnv } from '../../api/client'
import { PageHeader } from '../../components/ui/PageHeader'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField } from '../../lib/caso/caseStore'
import { formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { CaseInput, CaseSelect, PlanillaInput } from '../caso/CaseFields'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { interestReport, updateReport } from '../exportacion/reportData'
import { AdicionalTituloFields } from '../intereses/AdicionalTituloFields'
import { PASO_ADICIONAL, adicionalVacio, type AdicionalDraft } from '../intereses/adicionalTitulo'
import { TasaInteresSelector } from '../intereses/TasaInteresSelector'
import { TASA_POR_DEFECTO, tasasInteres, type TasaInteres } from '../intereses/tasasInteres'
import {
  appendRows, importInterestRows, importUpdateRows, interestExample, issuesByPath, offeredUpdateSeries, parseInterest, parseUpdate, updateExample, updateSeries,
  type InterestRequest, type InterestResult, type InterestRow, type UpdateRequest, type UpdateResult, type UpdateRow,
  type UpdateSeries,
} from './calculatorDrafts'
import { CurrencyConverter } from './ConversorDeMoneda'
import { AmountsByPeriod } from './MontosDelPeriodo'
import { ApiMessage, Kpi, ResultLayout, RowsEditor, SubmitButton } from './PiezasDeCalculadora'

type Vista = 'intereses' | 'actualizacion' | 'monedas' | 'montos'

/**
 * Calculadoras (DESIGN.md §11.16, contratos T-79, T-94, T-100 y T-234): los intereses de una lista de importes con la
 * tasa pasiva del BCRA o una de ARCA, la actualización de importes por IPC, RIPTE o ISBIC, el pase a pesos de importes en
 * monedas anteriores y los montos oficiales de un mes.
 * La pantalla no calcula: muestra lo que informa la API.
 */
export function CalculadorasPage() {
  const [vista, setVista] = useCaseField<Vista>('calculadoras.vista', 'intereses')
  return (
    <div className="report-print grid min-w-0 gap-6">
      <PageHeader icon={Calculator} title="Calculadoras" vineta="abaco">
        Intereses, importes actualizados, monedas anteriores y los montos oficiales de un mes. Cada número, con su fuente.
      </PageHeader>
      <div role="group" aria-label="Calculadora" className="segmented-group no-print justify-self-start">
        <button type="button" className="segmented-btn" aria-pressed={vista === 'intereses'} onClick={() => setVista('intereses')}>
          Intereses
        </button>
        <button type="button" className="segmented-btn" aria-pressed={vista === 'actualizacion'} onClick={() => setVista('actualizacion')}>
          Actualizar importes
        </button>
        <button type="button" className="segmented-btn" aria-pressed={vista === 'monedas'} onClick={() => setVista('monedas')}>
          Monedas anteriores
        </button>
        <button type="button" className="segmented-btn" aria-pressed={vista === 'montos'} onClick={() => setVista('montos')}>
          Montos de un período
        </button>
      </div>
      {vista === 'intereses' && <InterestCalculator />}
      {vista === 'actualizacion' && <UpdateCalculator />}
      {vista === 'monedas' && <CurrencyConverter />}
      {vista === 'montos' && <AmountsByPeriod />}
    </div>
  )
}

function InterestCalculator() {
  const [draft, setDraft] = useCaseField('calculadoras.intereses', {
    fecha_liquidacion: '', tasa: TASA_POR_DEFECTO as TasaInteres, importes: [{ id: 0, fecha: '', monto: '', concepto: '' }] as InterestRow[],
    adicional: adicionalVacio as AdicionalDraft | undefined,
  })
  const tasa = draft.tasa ?? TASA_POR_DEFECTO
  const adicional = draft.adicional ?? adicionalVacio
  const [saved, setSaved] = useCaseField<InterestResult | undefined>('calculadoras.intereses.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: (body: InterestRequest) => {
      const example = apiEnv.mode === 'mock' ? interestExample(body) : undefined
      return apiClient.POST('/v1/intereses', { body, ...(example ? { headers: { Prefer: 'example=' + example } } : {}) })
    },
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending || reading) return
    const parsed = parseInterest(draft)
    if (!parsed.success) {
      calculation.reset()
      setErrors(issuesByPath(parsed.error.issues))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  const mesa = useMesa({
    resultado: result, claves: [draft], calculando: calculation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(calculation.data?.error) || calculation.isError,
    recalcular: () => {
      const parsed = reading ? undefined : parseInterest(draft)
      if (parsed?.success) calculation.mutate(parsed.data)
      return Boolean(parsed?.success)
    },
  })
  const ocupado = calculation.isPending && !mesa.automatico

  return (
    <Mesa mesa={mesa} id="calc-intereses"
      datos={[
        { rotulo: 'Se liquida al', valor: formatIsoDate(draft.fecha_liquidacion) },
        { rotulo: 'Tasa', valor: tasasInteres[tasa].sello },
        { rotulo: 'Importes', valor: String(draft.importes.length) },
      ]}
      lectura={result && { rotulo: 'Total con intereses', valor: formatPesos(result.totales.total) }}
      formulario={<form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate onSubmit={submit} aria-labelledby="calc-intereses">
        <div className="grid gap-1">
          <h2 id="calc-intereses" className="surface-heading m-0">Calculadora de intereses</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Cada importe gana intereses desde su fecha hasta la de liquidación, con la tasa que elijas. Para una sentencia,
            con prescripción, aguinaldo y pagos a cuenta, usá la liquidación.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá estos campos antes de calcular" />}
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Fecha de liquidación</legend>
          <CaseInput id="calc-fecha-liquidacion" label="Fecha de liquidación" type="date" required
            hint="Hasta cuándo corren los intereses." value={draft.fecha_liquidacion} error={errors.fecha_liquidacion}
            onChange={(fecha_liquidacion) => setDraft((current) => ({ ...current, fecha_liquidacion }))} />
        </fieldset>
        <TasaInteresSelector name="calc-tasa" value={tasa} disabled={ocupado}
          onChange={(nueva) => setDraft((current) => ({ ...current, tasa: nueva }))} />
        {tasa === TASA_POR_DEFECTO && (
          <AdicionalTituloFields id="calc-adicional" value={adicional} errors={errors} disabled={ocupado}
            onChange={(nuevo) => setDraft((current) => ({ ...current, adicional: nuevo }))} />
        )}
        <RowsEditor kind="fecha" rows={draft.importes} errors={errors} disabled={ocupado}
          blank={() => ({ fecha: '', monto: '', concepto: '' })}
          onChange={(importes) => setDraft((current) => ({ ...current, importes }))} />
        <PlanillaInput id="calc-planilla-intereses" label="Elegir una planilla de importes" columns="Columnas: fecha, monto y concepto (opcional)."
          example="31/03/2024	100000,00	Diferencia de marzo" onBusy={setReading}
          onImport={(text) => {
            const added = importInterestRows(text)
            setDraft((current) => ({ ...current, importes: appendRows(current.importes, added) }))
            return added.length
          }} />
        <ApiMessage onCorregir={(campo, problema) => setErrors({ [campo]: problema })}
          error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          suggestion={tasa === TASA_POR_DEFECTO
            ? 'La tasa pasiva está cargada desde el 01/04/1991 hasta la última publicación del BCRA.'
            : 'Las tasas de ARCA están cargadas desde el 02/04/1991.'} />
        <SubmitButton busy={ocupado || reading} pending={ocupado}>Calcular intereses</SubmitButton>
      </form>}>
      {result && <InterestResults result={result} />}
    </Mesa>
  )
}

function UpdateCalculator() {
  const [draft, setDraft] = useCaseField('calculadoras.actualizacion', {
    serie: 'ipc' as UpdateSeries | '', periodo_destino: '', importes: [{ id: 0, periodo: '', monto: '', concepto: '' }] as UpdateRow[],
  })
  const [saved, setSaved] = useCaseField<UpdateResult | undefined>('calculadoras.actualizacion.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: (body: UpdateRequest) => {
      // En la demostración, Prism responde con el ejemplo de la serie elegida.
      const example = apiEnv.mode === 'mock' ? updateExample(body.serie) : undefined
      return apiClient.POST('/v1/actualizacion', { body, ...(example ? { headers: { Prefer: `example=${example}` } } : {}) })
    },
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)
  const seriesOptions = Object.fromEntries(offeredUpdateSeries.map((key) => [key, updateSeries[key].label])) as Partial<Record<UpdateSeries, string>>

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending || reading) return
    const parsed = parseUpdate(draft)
    if (!parsed.success) {
      calculation.reset()
      setErrors(issuesByPath(parsed.error.issues))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  const mesa = useMesa({
    resultado: result, claves: [draft], calculando: calculation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(calculation.data?.error) || calculation.isError,
    recalcular: () => {
      const parsed = reading ? undefined : parseUpdate(draft)
      if (parsed?.success) calculation.mutate(parsed.data)
      return Boolean(parsed?.success)
    },
  })
  const ocupado = calculation.isPending && !mesa.automatico

  return (
    <Mesa mesa={mesa} id="calc-actualizacion"
      datos={[
        draft.serie !== '' && { rotulo: 'Serie', valor: updateSeries[draft.serie].sello },
        { rotulo: 'A valores de', valor: formatPeriodo(draft.periodo_destino) },
        { rotulo: 'Importes', valor: String(draft.importes.length) },
      ]}
      lectura={result && { rotulo: 'Total actualizado', valor: formatPesos(result.totales.actualizado) }}
      formulario={<form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate onSubmit={submit} aria-labelledby="calc-actualizacion">
        <div className="grid gap-1">
          <h2 id="calc-actualizacion" className="surface-heading m-0">Actualizar importes</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Lleva cada importe de su mes al de destino con la serie elegida. Es una cuenta sobre el índice: no es la movilidad
            legal ni un criterio judicial.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá estos campos antes de calcular" />}
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Serie y destino</legend>
          <CaseSelect<UpdateSeries | ''> id="calc-serie" label="Serie" required options={seriesOptions}
            hint={draft.serie ? updateSeries[draft.serie].help : undefined} value={draft.serie} error={errors.serie}
            onChange={(serie) => setDraft((current) => ({ ...current, serie }))} />
          <CaseInput id="calc-periodo-destino" label="Período de destino" type="month" required
            hint="El mes al que se llevan los importes." value={draft.periodo_destino} error={errors.periodo_destino}
            onChange={(periodo_destino) => setDraft((current) => ({ ...current, periodo_destino }))} />
        </fieldset>
        <RowsEditor kind="periodo" rows={draft.importes} errors={errors} disabled={ocupado}
          blank={() => ({ periodo: '', monto: '', concepto: '' })}
          onChange={(importes) => setDraft((current) => ({ ...current, importes }))} />
        <PlanillaInput id="calc-planilla-actualizacion" label="Elegir una planilla de importes" columns="Columnas: período, monto y concepto (opcional)."
          example="01/2020	10000,00	Cuota de enero" onBusy={setReading}
          onImport={(text) => {
            const added = importUpdateRows(text)
            setDraft((current) => ({ ...current, importes: appendRows(current.importes, added) }))
            return added.length
          }} />
        <ApiMessage onCorregir={(campo, problema) => setErrors({ [campo]: problema })}
          error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          suggestion="Revisá que los meses estén en la serie: en Índices oficiales está la cobertura de cada una." />
        <SubmitButton busy={ocupado || reading} pending={ocupado}>Actualizar importes</SubmitButton>
      </form>}>
      {result && <UpdateResults result={result} />}
    </Mesa>
  )
}

/** El sello nombra la tasa; con el adicional de la sentencia, el porcentaje que informa su paso (T-110). */
function selloDeLaTasa(result: InterestResult) {
  const adicional = result.trazabilidad.find(({ paso }) => paso === PASO_ADICIONAL)
  const sello = tasasInteres[result.tasa].sello
  return adicional ? `${sello} + ${formatDecimal(adicional.valor)} %` : sello
}

export function InterestResults({ result }: { result: InterestResult }) {
  return (
    <ResultLayout id="calc-resultado-intereses" title="Total con intereses" amount={result.totales.total} source={result}
      periodo={`Al ${formatIsoDate(result.fecha_liquidacion)}`} versionDatos={result.version_datos}
      seal={`${selloDeLaTasa(result)} al ${formatIsoDate(result.fecha_liquidacion)}`}
      report={<ExportToolbar buildReport={() => interestReport(result, apiEnv.mode === 'mock')} />}
      warnings={result.advertencias} trace={result.trazabilidad} criterios={result.criterios}
      partes={[
        { id: 'capital', nombre: 'Capital', valor: result.totales.capital, tono: 'verde', paso: pasoDelImporte(result.trazabilidad, result.totales.capital) },
        { id: 'intereses', nombre: 'Intereses', valor: result.totales.intereses, tono: 'oro', tramada: true, paso: pasoDelImporte(result.trazabilidad, result.totales.intereses) },
      ]}
      kpis={<>
        <Kpi label="Fecha de liquidación"><time dateTime={result.fecha_liquidacion} className="tabular-amount">{formatIsoDate(result.fecha_liquidacion)}</time></Kpi>
      </>}
      table={
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">Intereses de cada importe</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Fecha</th>
                <th scope="col" className="text-start">Concepto</th>
                <th scope="col" className="text-end">Importe</th>
                <th scope="col" className="col-p3 text-end">Coeficiente</th>
                <th scope="col" className="text-end">Intereses</th>
                <th scope="col" className="col-total text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {result.importes.map((importe, index) => (
                <tr key={index}>
                  <th scope="row" className="text-start tabular-amount">{formatIsoDate(importe.fecha)}</th>
                  <td className="text-start">{importe.concepto ?? <span className="text-slate-500">—</span>}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.monto} weight="normal" /></td>
                  <td className="col-p3 text-end font-mono text-xs tabular-amount">{importe.coeficiente.replace('.', ',')}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.interes} weight="medium" /></td>
                  <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={importe.total} weight="semibold" /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="text-start">Totales</th>
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.capital} weight="semibold" /></td>
                <td className="col-p3" />
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.intereses} weight="semibold" /></td>
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.total} weight="semibold" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } />
  )
}

export function UpdateResults({ result }: { result: UpdateResult }) {
  return (
    <ResultLayout id="calc-resultado-actualizacion" title="Total actualizado" amount={result.totales.actualizado} source={result}
      periodo={`A valores de ${formatPeriodo(result.periodo_destino)}`} versionDatos={result.version_datos}
      seal={`${updateSeries[result.serie].sello} de ${formatPeriodo(result.periodo_destino)}`}
      report={<ExportToolbar buildReport={() => updateReport(result, apiEnv.mode === 'mock')} />}
      warnings={result.advertencias} trace={result.trazabilidad} criterios={result.criterios}
      kpis={<>
        <Kpi label="Total original" tone="official"><MoneyDisplay amount={result.totales.original} /></Kpi>
        <Kpi label={`${updateSeries[result.serie].sello} de ${formatPeriodo(result.periodo_destino)}`}>
          <span className="font-semibold tabular-amount">{formatDecimal(result.valor_destino)}</span>
        </Kpi>
        <Kpi label="Unidad"><span className="text-sm text-slate-700">{result.unidad}</span></Kpi>
      </>}
      table={
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">Cada importe actualizado</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Período</th>
                <th scope="col" className="text-start">Concepto</th>
                <th scope="col" className="text-end">Importe</th>
                <th scope="col" className="col-p3 text-end">Valor de la serie</th>
                <th scope="col" className="col-p3 text-end">Coeficiente</th>
                <th scope="col" className="text-end">Variación</th>
                <th scope="col" className="col-total text-end">Actualizado</th>
              </tr>
            </thead>
            <tbody>
              {result.importes.map((importe, index) => (
                <tr key={index}>
                  <th scope="row" className="text-start tabular-amount">{formatPeriodo(importe.periodo)}</th>
                  <td className="text-start">{importe.concepto ?? <span className="text-slate-500">—</span>}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.monto} weight="normal" /></td>
                  <td className="col-p3 text-end tabular-amount">{formatDecimal(importe.valor_origen)}</td>
                  <td className="col-p3 text-end font-mono text-xs tabular-amount">{importe.coeficiente.replace('.', ',')}</td>
                  <td className="text-end whitespace-nowrap tabular-amount">{formatDecimal(importe.variacion)} %</td>
                  <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={importe.actualizado} weight="semibold" /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="text-start">Totales</th>
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.original} weight="semibold" /></td>
                <td className="col-p3" />
                <td className="col-p3" />
                <td />
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.actualizado} weight="semibold" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } />
  )
}
