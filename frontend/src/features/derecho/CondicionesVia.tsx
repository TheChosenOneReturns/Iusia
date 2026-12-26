import { CircleHelp, ExternalLink } from 'lucide-react'
import { condicionesDeVia, leyPuam, reglamentacion, temaYDetalle, tramitePuam, type Via } from './evaluacionVia'

export function CondicionesVia({ via }: { via: Via }) {
  const puam = via.prestacion === 'puam'
  const condiciones = condicionesDeVia(via)
  if (!puam && !condiciones.length) return null

  return (
    <div className="grid gap-2 border-t border-slate-200 pt-3 text-sm text-slate-700">
      <p className="m-0 flex items-center gap-2 font-semibold text-slate-900">
        <CircleHelp aria-hidden="true" size={16} className="shrink-0" />
        A confirmar ante ANSES
      </p>
      {condiciones.length > 0 && (
        <ul className="m-0 grid list-disc gap-1 ps-5">
          {condiciones.map((item) => {
            const [tema, detalle] = temaYDetalle(item)
            return <li key={item}>{tema && <strong className="font-semibold text-slate-900">{tema}. </strong>}{detalle}</li>
          })}
        </ul>
      )}
      {puam && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-link">
          <a href={leyPuam} target="_blank" rel="noreferrer" className="underline">Ley 27.260 · arts. 13 a 16</a>
          <a href={reglamentacion} target="_blank" rel="noreferrer" className="underline">Decreto 110/2018 · anexo II</a>
          <a href={tramitePuam} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
            Requisitos del trámite <ExternalLink aria-hidden="true" size={12} />
          </a>
        </div>
      )}
    </div>
  )
}
