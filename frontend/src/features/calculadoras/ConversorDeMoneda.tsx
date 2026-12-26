import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { apiClient, apiEnv } from '../../api/client'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField } from '../../lib/caso/caseStore'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { CaseSelect, PlanillaInput } from '../caso/CaseFields'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { currencyReport } from '../exportacion/reportData'
import {
  appendRows, importCurrencyRows, issuesByPath, parseCurrency,
  type CurrencyRequest, type CurrencyResult, type CurrencyRow,
} from './calculatorDrafts'
import { currencies, currencyLabels } from '../../lib/monedas'
import { ApiMessage, Kpi, ResultLayout, RowsEditor, SubmitButton } from './PiezasDeCalculadora'

const blankRow = (): Omit<CurrencyRow, 'id'> => ({ periodo: '', moneda: '', monto: '', concepto: '' })

/**
 * «Monedas anteriores» (DESIGN.md §21.1bl, contrato T-234): importes en australes, pesos argentinos, pesos ley o pesos
 * moneda nacional, llevados a pesos con la norma de cada cambio. La pantalla no divide ni elige la moneda del mes: lo
 * hace la API.
 */
export function CurrencyConverter() {
  const [draft, setDraft] = useCaseField('calculadoras.monedas', { importes: [{ ...blankRow(), id: 0 }] as CurrencyRow[] })
  const [saved, setSaved] = useCaseField<CurrencyResult | undefined>('calculadoras.monedas.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: (body: CurrencyRequest) => apiClient.POST('/v1/conversion-moneda', { body }),
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending || reading) return
    const parsed = parseCurrency(draft)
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
      const parsed = reading ? undefined : parseCurrency(draft)
      if (parsed?.success) calculation.mutate(parsed.data)
      return Boolean(parsed?.success)
    },
  })
  const ocupado = calculation.isPending && !mesa.automatico

  return (
    <Mesa mesa={mesa} id="calc-monedas"
      datos={[{ rotulo: 'Importes', valor: String(draft.importes.length) }]}
      lectura={result && { rotulo: 'Total en pesos', valor: formatPesos(result.totales.convertido) }}
      formulario={<form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate onSubmit={submit} aria-labelledby="calc-monedas">
        <div className="grid gap-1">
          <h2 id="calc-monedas" className="surface-heading m-0">Monedas anteriores</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Pasa a pesos un importe en australes, pesos argentinos, pesos ley o pesos moneda nacional. Con el mes alcanza: la
            moneda es la que regía. Cambia la unidad y no actualiza por inflación.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá estos campos antes de convertir" />}
        <RowsEditor kind="periodo" rows={draft.importes} errors={errors} disabled={ocupado} blank={blankRow}
          onChange={(importes) => setDraft((current) => ({ ...current, importes }))}
          extra={(row, index, edit) => (
            <CaseSelect id={`calc-moneda-${row.id}`} label={`Moneda ${index + 1}`} emptyLabel="La que regía en el mes"
              options={currencyLabels} value={row.moneda} error={errors[`importes.${index}.moneda`]}
              onChange={(moneda) => edit({ moneda })} />
          )} />
        <PlanillaInput id="calc-planilla-monedas" label="Elegir una planilla de importes"
          columns="Columnas: mes, monto y, si querés, concepto y moneda (por ejemplo, australes)."
          example="06/1991	5.000.000,00	Sueldo de junio" onBusy={setReading}
          onImport={(text) => {
            const added = importCurrencyRows(text)
            setDraft((current) => ({ ...current, importes: appendRows(current.importes, added) }))
            return added.length
          }} />
        <ApiMessage onCorregir={(campo, problema) => setErrors({ [campo]: problema })}
          error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          suggestion="Revisá el mes: la primera moneda de la tabla es el peso moneda nacional, de noviembre 1881." />
        <SubmitButton busy={ocupado || reading} pending={ocupado}>Convertir a pesos</SubmitButton>
      </form>}>
      {result && <CurrencyResults result={result} />}
    </Mesa>
  )
}

/** El importe al centavo. En el teléfono, el valor exacto va debajo y no en su propia columna. */
function PesosCell({ rounded, exact }: { rounded: string; exact: string }) {
  return (
    <td className="col-total text-end">
      <span className="whitespace-nowrap"><MoneyDisplay amount={rounded} weight="semibold" /></span>
      <span className="block font-mono text-xs font-normal tabular-amount sm:hidden">
        <span className="sr-only">Valor exacto: </span>{formatDecimal(exact)}
      </span>
    </td>
  )
}

export function CurrencyResults({ result }: { result: CurrencyResult }) {
  const { importes, totales } = result
  const cambios = result.trazabilidad.length - 1
  return (
    <ResultLayout id="calc-resultado-monedas" title="Total en pesos" amount={totales.convertido} source={result}
      periodo="En pesos, la moneda vigente desde 1992" versionDatos={result.version_datos} seal="Convertido a pesos"
      report={<ExportToolbar buildReport={() => currencyReport(result, apiEnv.mode === 'mock')} />}
      warnings={result.advertencias} trace={result.trazabilidad} criterios={result.criterios}
      kpis={<>
        <Kpi label="Valor exacto" tone="official">
          <span className="font-semibold tabular-amount break-all">$ {formatDecimal(totales.convertido_exacto)}</span>
        </Kpi>
        <Kpi label="Importes"><span className="tabular-amount">{importes.length}</span></Kpi>
        <Kpi label="Cambios de moneda"><span className="tabular-amount">{cambios}</span></Kpi>
      </>}
      table={
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">Cada importe en pesos</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Mes</th>
                <th scope="col" className="col-p3 text-start">Concepto</th>
                <th scope="col" className="text-end">Importe</th>
                <th scope="col" className="col-p3 text-end">Unidades por peso</th>
                <th scope="col" className="hidden text-end sm:table-cell">Valor exacto</th>
                <th scope="col" className="col-total text-end">En pesos</th>
              </tr>
            </thead>
            <tbody>
              {importes.map((importe, index) => (
                <tr key={index}>
                  <th scope="row" className="text-start tabular-amount">
                    {importe.periodo ? formatPeriodo(importe.periodo) : <span className="text-slate-500">—</span>}
                  </th>
                  <td className="col-p3 text-start">{importe.concepto ?? <span className="text-slate-500">—</span>}</td>
                  <td className="text-end">
                    <span className="tabular-amount whitespace-nowrap">{formatDecimal(importe.monto)}</span>
                    <span className="block text-xs text-slate-600">{currencies[importe.moneda].name}</span>
                  </td>
                  <td className="col-p3 text-end tabular-amount whitespace-nowrap">{formatDecimal(importe.unidades_por_peso)}</td>
                  <td className="hidden text-end font-mono text-xs tabular-amount sm:table-cell">{formatDecimal(importe.convertido_exacto)}</td>
                  <PesosCell rounded={importe.convertido} exact={importe.convertido_exacto} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="text-start">Total</th>
                <td className="col-p3" />
                <td />
                <td className="col-p3" />
                <td className="hidden text-end font-mono text-xs tabular-amount sm:table-cell">{formatDecimal(totales.convertido_exacto)}</td>
                <PesosCell rounded={totales.convertido} exact={totales.convertido_exacto} />
              </tr>
            </tfoot>
          </table>
        </div>
      } />
  )
}
