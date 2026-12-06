import { AlertTriangle, ArrowRight, ChevronDown, Info, Trophy, XCircle } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { paseALiquidacion, type ComparativoResultado, type EscenarioComparado } from './comparativoDraft'

const porcentaje = (valor: string) => `${valor.startsWith('-') ? '' : '+'}${valor.replace('.', ',')} %`
const conSigno = (monto: string) => (monto.startsWith('-') ? formatPesos(monto) : `+${formatPesos(monto)}`)

/**
 * El ancho de cada barra es la proporción del total de su escenario sobre el mayor: solo coloca en pantalla los
 * importes que dio la API (DESIGN.md §2, el frontend no calcula montos).
 */
function anchoDeBarra(total: string, mayor: number) {
  const valor = Number(total)
  if (!(mayor > 0) || !(valor > 0)) return '0%'
  return `${Math.max(2, Math.round((valor / mayor) * 100))}%`
}

function Fila({ escenario, mayor, esMayor }: { escenario: EscenarioComparado; mayor: number; esMayor: boolean }) {
  if (!escenario.disponible) {
    return (
      <tr className="comparativo-fila is-no-disponible">
        <th scope="row">
          <span className="comparativo-nombre">{escenario.nombre}</span>
        </th>
        <td colSpan={4} className="text-sm text-slate-700">
          <span className="inline-flex items-center gap-1.5"><XCircle aria-hidden="true" size={14} /> No se pudo calcular.</span>{' '}
          {escenario.motivo}
        </td>
      </tr>
    )
  }
  const total = escenario.totales!.total
  return (
    <tr className="comparativo-fila" data-mayor={esMayor || undefined}>
      <th scope="row">
        <span className="comparativo-nombre">
          {escenario.nombre}
          {esMayor && <StatusPill tone="positive" icon={Trophy}>Mayor retroactivo</StatusPill>}
        </span>
        <span className="comparativo-descripcion">{escenario.descripcion}</span>
      </th>
      <td className="tabular-amount">{formatPesos(escenario.haber_inicial!)}</td>
      <td className="tabular-amount">{formatPesos(escenario.haber_final!)}</td>
      <td className="tabular-amount">
        {conSigno(escenario.diferencia_mensual!)}
        {escenario.diferencia_porcentual && <span className="comparativo-porcentaje">{porcentaje(escenario.diferencia_porcentual)}</span>}
      </td>
      <td className="comparativo-total">
        <MoneyDisplay amount={total} />
        <span className="comparativo-barra" aria-hidden="true"><span style={{ inlineSize: anchoDeBarra(total, mayor) }} /></span>
      </td>
    </tr>
  )
}

function Detalle({ resultado, escenario }: { resultado: ComparativoResultado; escenario: EscenarioComparado }) {
  const pase = paseALiquidacion(resultado, escenario)
  if (!escenario.disponible || !pase) return null
  const { totales, tope } = escenario
  return (
    <details className="surface comparativo-detalle">
      <summary className="comparativo-detalle-resumen">
        <span className="grid min-w-0 gap-0.5">
          <span className="font-semibold text-slate-900">{escenario.nombre}</span>
          <span className="text-xs text-slate-600">Retroactivo {formatPesos(totales!.total)} · haber en {formatPeriodo(resultado.periodo_hasta)} {formatPesos(escenario.haber_final!)}</span>
        </span>
        <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
      </summary>
      <div className="grid gap-4 px-4 pb-4 sm:px-6 sm:pb-6">
        <p className="m-0 text-sm text-slate-700">{escenario.descripcion}</p>
        <dl className="verdict-kpis m-0 sm:grid-cols-2 lg:grid-cols-4">
          <div className="verdict-kpi is-official">
            <dt className="text-xs font-medium text-slate-600">Capital</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.capital} /></dd>
          </div>
          <div className="verdict-kpi is-judicial">
            <dt className="text-xs font-medium text-slate-600">Intereses</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.intereses} /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Total</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.total} /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Mayor quita del tope</dt>
            <dd className="m-0 flex flex-wrap items-center gap-2 text-lg">
              <span className="tabular-amount font-semibold">{tope!.quita_maxima.replace('.', ',')} %</span>
              {tope!.supera_umbral && <StatusPill tone="warning">Llega al 15 %</StatusPill>}
            </dd>
          </div>
        </dl>
        {escenario.advertencias && escenario.advertencias.length > 0 && (
          <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700" aria-label={`Avisos de ${escenario.nombre}`}>
            {escenario.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        )}
        <StepTraceList steps={escenario.trazabilidad ?? []} />
        <div className="flex flex-wrap items-center gap-3">
          <ShellLink to="/liquidacion" state={pase} className="inicio-primario">
            Liquidar este escenario <ArrowRight aria-hidden="true" size={16} />
          </ShellLink>
          <span className="text-xs text-slate-600">Lleva el haber inicial, los tramos, el tope y las fechas a Liquidación, para sumar lo cobrado y los pagos.</span>
        </div>
      </div>
    </details>
  )
}

export function ComparativoResults({ resultado }: { resultado: ComparativoResultado }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [resultado])
  const disponibles = resultado.escenarios.filter((e) => e.disponible)
  const mayor = resultado.escenarios.find((e) => e.nombre === resultado.mayor_total)
  const mayorTotal = Math.max(0, ...disponibles.map((e) => Number(e.totales!.total)))
  const hasta = formatPeriodo(resultado.periodo_hasta)

  return (
    <div className="grid min-w-0 gap-5">
      <section aria-labelledby="comparativo-veredicto" className="surface overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={heading} tabIndex={-1} id="comparativo-veredicto" className="m-0 text-sm font-semibold text-white/90">
              {mayor ? 'El escenario que más paga' : 'Ningún escenario da retroactivo'}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">Datos {formatPeriodo(resultado.version_datos)}</StatusPill>
              <StatusPill tone="ink">{resultado.cobrado === 'estimado' ? 'Cobrado estimado' : 'Cobrado informado'}</StatusPill>
            </div>
          </div>
          {mayor ? (
            <>
              <VerdictAmount amount={mayor.totales!.total} source={resultado} />
              <p className="m-0 text-base font-semibold text-white">{mayor.nombre}</p>
              <p className="m-0 text-sm text-white/85">
                {conSigno(mayor.diferencia_mensual!)} por mes en {hasta}
                {mayor.diferencia_porcentual && ` (${porcentaje(mayor.diferencia_porcentual)})`}
                {' · '}reclamo del {formatIsoDate(resultado.fecha_reclamo)}, intereses al {formatIsoDate(resultado.fecha_liquidacion)}
              </p>
            </>
          ) : (
            <p className="m-0 text-sm text-white/85">
              Con los escenarios que aplican al caso, el haber de {hasta} no supera lo que paga ANSES.
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="comparativo-escenarios" className="surface grid min-w-0 gap-3 p-4 sm:p-6">
        <div className="grid gap-1">
          <h2 id="comparativo-escenarios" className="surface-heading m-0">Escenarios</h2>
          <p className="m-0 text-sm text-slate-700">
            Lo que pagó ANSES en {hasta}: <span className="font-semibold tabular-amount">{formatPesos(resultado.cobrado_final)}</span>
            {resultado.cobrado === 'estimado' ? ', estimado con el cálculo legal.' : ', según los haberes informados.'}
          </p>
        </div>
        <DataTableRegion labelledBy="comparativo-escenarios" minWidth="46rem">
          <table className="data-table comparativo-tabla">
            <thead>
              <tr>
                <th scope="col">Escenario</th>
                <th scope="col">Haber inicial</th>
                <th scope="col">Haber en {hasta}</th>
                <th scope="col">Diferencia por mes</th>
                <th scope="col">Retroactivo con intereses</th>
              </tr>
            </thead>
            <tbody>
              {resultado.escenarios.map((escenario) => (
                <Fila key={escenario.nombre} escenario={escenario} mayor={mayorTotal} esMayor={escenario.nombre === resultado.mayor_total} />
              ))}
            </tbody>
          </table>
        </DataTableRegion>
        {resultado.no_aplican.length > 0 && (
          <div className="comparativo-no-aplican">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Info aria-hidden="true" size={15} /> No se comparan</span>
            <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700">
              {resultado.no_aplican.map(({ nombre, motivo }) => <li key={nombre}><span className="font-medium text-slate-900">{nombre}:</span> {motivo}</li>)}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="comparativo-detalles" className="grid gap-3">
        <h2 id="comparativo-detalles" className="surface-heading m-0">Detalle y trazabilidad de cada escenario</h2>
        {resultado.escenarios.map((escenario) => <Detalle key={escenario.nombre} resultado={resultado} escenario={escenario} />)}
      </section>

      {resultado.advertencias.length > 0 && (
        <div className="callout-banner is-warning grid gap-1.5" role="note">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle aria-hidden="true" size={16} /> A tener en cuenta</span>
          <ul className="m-0 grid gap-1 ps-5 text-sm">
            {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      <section aria-labelledby="comparativo-trazabilidad" className="surface grid gap-3 p-4 sm:p-6">
        <h2 id="comparativo-trazabilidad" className="surface-heading m-0">Lo que pagó ANSES</h2>
        <StepTraceList steps={resultado.trazabilidad} />
      </section>
    </div>
  )
}
