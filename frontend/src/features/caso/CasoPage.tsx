import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo } from '../../lib/format'

export function CasoPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-teal-800">
          Módulo F2 · Entrada del expediente
        </p>
        <h1
          id="main-heading"
          tabIndex={-1}
          className="m-0 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
        >
          Carga del caso e historia laboral
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Registrá el régimen previsional, las fechas de nacimiento, cese o solicitud y los períodos de servicios en relación de dependencia, autónomos o mixtos (carga manual o importación CSV).
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs grid gap-4">
        <h2 className="m-0 text-lg font-semibold text-slate-900">
          Alcance del módulo e integración con el contrato
        </h2>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          En la tarea <strong>T-12</strong> este formulario validará estructura contra los esquemas generados desde{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">contracts/openapi.yaml</code>{' '}
          (fechas ISO como <time dateTime="2026-11-30">{formatIsoDate('2026-11-30')}</time> y períodos mensuales como{' '}
          <span className="tabular-amount font-medium">{formatPeriodo('2026-11')}</span>) antes de consultar{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">GET /v1/montos/&#123;periodo&#125;</code> y enviar el cálculo al backend.
        </p>
        <div className="flex flex-wrap gap-2">
          <NormBadge norma="Ley 24.241 arts. 19 y 24" fuente="InfoLEG" />
          <NormBadge norma="Res. SSS 3/2021" fuente="Boletín Oficial" />
        </div>
      </section>
    </div>
  )
}
