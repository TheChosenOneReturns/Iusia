import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'

export function MovilidadPage() {
  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1
          id="main-heading"
          tabIndex={-1}
          className="display-heading"
        >
          Simulador de movilidad previsional
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Evolución mensual del haber y comparación de criterios de movilidad.
        </p>
      </div>

      <section className="surface grid min-w-0 gap-4 p-4 sm:p-6">
        <h2 className="surface-heading m-0">
          Ejemplo de evolución mensual
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <caption className="text-start text-xs text-slate-600 pb-2">
              Vista previa con un importe de ejemplo.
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
