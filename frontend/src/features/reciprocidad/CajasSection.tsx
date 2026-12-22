import { ExternalLink } from 'lucide-react'
import { fundName } from '../caso/serviceFund'
import type { Reciprocidad } from './reciprocidad'

/** Los servicios en cada caja, quién puede otorgar y qué parte paga ANSES (T-174). Todo sale de la respuesta. */
export function CajasSection({ reciprocidad }: { reciprocidad: Reciprocidad }) {
  const { cajas, explicacion, prorrata, norma, fuente_url } = reciprocidad
  return (
    <section aria-labelledby="cajas-titulo" className="grid min-w-0 gap-4 p-4 sm:p-6">
      <h2 id="cajas-titulo" className="surface-heading m-0">Servicios en más de una caja</h2>
      <p className="m-0 text-sm text-slate-800">{explicacion}</p>
      <div className="data-table-wrap print-scroll">
        <table className="data-table">
          <caption className="sr-only">Tiempo con aportes en cada caja</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Caja</th>
              <th scope="col" className="text-end">Meses con aportes</th>
              <th scope="col" className="text-start">Puede otorgar</th>
            </tr>
          </thead>
          <tbody>
            {cajas.map(({ caja, nombre, meses, puede_otorgar }) => (
              <tr key={caja + (nombre ?? '')}>
                <th scope="row" className="text-start font-medium text-slate-900">{fundName(caja, nombre)}</th>
                <td className="text-end tabular-amount">{meses}</td>
                <td>{puede_otorgar ? 'Sí' : 'No'}</td>
              </tr>
            ))}
            {prorrata && (
              <tr className="bg-teal-50/50">
                <th scope="row" className="text-start font-semibold text-slate-950">Total, cada mes una vez</th>
                <td className="text-end font-semibold tabular-amount">{prorrata.meses_total}</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-xs text-slate-600">
        {norma} · <a href={fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a>
      </p>
    </section>
  )
}
