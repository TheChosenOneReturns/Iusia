import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'

export function MovilidadPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-teal-800">
          Módulo F4 · POST /v1/movilidad · GET /v1/indices/&#123;serie&#125;
        </p>
        <h1
          id="main-heading"
          tabIndex={-1}
          className="m-0 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
        >
          Simulador de movilidad previsional
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Evolución mensual encadenada por tramos normativos (Ley 26.417, Ley 27.426, decretos 2020, Ley 27.609 y DNU 274/2024) y comparación contra criterios judiciales.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs grid gap-4">
        <h2 className="m-0 text-lg font-semibold text-slate-900">
          Estructura tabular accesible para series mensuales
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="text-start text-xs text-slate-600 pb-2">
              Ejemplo estático de estructura de columnas del endpoint de movilidad (sin cálculo local)
            </caption>
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-start">
                <th scope="col" className="py-2.5 px-3 font-semibold text-slate-900">
                  Período
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-slate-900">
                  Régimen aplicado
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-slate-900 text-end">
                  Haber móvil informado
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200">
                <th scope="row" className="py-2.5 px-3 font-medium tabular-amount text-start">
                  {formatPeriodo('2026-11')}
                </th>
                <td className="py-2.5 px-3">
                  <NormBadge norma="DNU 274/2024 · Res. ANSES 304/2026" fuente="IPC INDEC (sep. 2026)" />
                </td>
                <td className="py-2.5 px-3 text-end">
                  <MoneyDisplay amount="1253182.22" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
