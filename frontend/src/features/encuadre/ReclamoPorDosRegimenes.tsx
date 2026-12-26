import { ExternalLink, Gavel } from 'lucide-react'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPesos } from '../../lib/format'
import { regimeLabels } from '../caso/specialRegime'
import type { EncuadreResultado } from './encuadreDraft'

/**
 * El reclamo por los haberes de dos regímenes especiales simultáneos (contrato T-187). Va aparte de las vías: ninguna
 * cambia, y lo que está en contra pesa lo mismo que lo que está a favor. Cada importe llega de la API.
 */
export function ReclamoPorDosRegimenes({ reclamo, vias }: {
  reclamo: NonNullable<EncuadreResultado['integracion']>
  vias: EncuadreResultado['vias']
}) {
  const [otro, universitario] = reclamo.regimenes
  const viaUniversitaria = vias.find(({ codigo }) => codigo === universitario.regimen)
  return (
    <section aria-labelledby="encuadre-reclamo" className="surface grid min-w-0 gap-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Gavel aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="encuadre-reclamo" className="surface-heading m-0">Reclamo posible: los haberes de los dos regímenes</h2>
        </div>
        <StatusPill tone="judicial" icon={Gavel}>
          {otro.regimen === 'investigador' ? 'Fallos de cámara' : 'Analogía con fallos de investigadores'}
        </StatusPill>
      </div>
      <p className="m-0 text-sm text-slate-700 prose-measure">
        La Ley 26.508 se opone a sumar los dos haberes por servicios simultáneos. Esta estimación muestra
        cuánto daría la suma si prosperara el reclamo.
      </p>
      {viaUniversitaria?.disponible === false && (
        <div className="callout-banner is-warning m-0 text-sm">
          <strong>La vía universitaria no está disponible.</strong>
          {viaUniversitaria.requisitos.filter(({ cumple }) => !cumple).map(({ requisito }) => (
            <p key={requisito} className="m-0">Requisito en discusión · {requisito}</p>
          ))}
        </div>
      )}
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
        {[otro, universitario].map(({ regimen, haber_regimen: haber }) => (
          <div key={regimen}>
            <dt className="text-sm text-slate-600">{regimeLabels[regimen]}</dt>
            <dd className="m-0"><MoneyDisplay amount={haber} /></dd>
          </div>
        ))}
        <div>
          <dt className="text-sm text-slate-600">Deducción del art. 9 ap. 2 (Ley 24.463)</dt>
          <dd className="m-0"><MoneyDisplay amount={reclamo.deduccion} /></dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Haber si prospera el reclamo</dt>
          <dd className="m-0"><MoneyDisplay amount={reclamo.haber} weight="semibold" /></dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-sm text-slate-600">Diferencia mensual estimada con la mejor de las dos vías</dt>
          <dd className="m-0 font-semibold tabular-amount text-judicial">+ {formatPesos(reclamo.diferencia)}</dd>
        </div>
      </dl>
      <dl className="reclamo-fallos m-0 grid gap-2 text-sm">
        <div>
          <dt className="font-semibold text-slate-900">A favor</dt>
          <dd className="m-0 text-slate-700">{reclamo.a_favor}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate-900">En contra</dt>
          <dd className="m-0 text-slate-700">{reclamo.en_contra}</dd>
        </div>
      </dl>
      <ul aria-label="A tener en cuenta en este caso" className="m-0 grid list-disc gap-1 ps-5 text-sm text-slate-700">
        {reclamo.notas.map((nota) => <li key={nota}>{nota}</li>)}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <NormBadge norma={reclamo.norma} />
        <a href={reclamo.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-link underline hover:text-link-hover">
          Texto oficial <ExternalLink aria-hidden="true" size={12} />
        </a>
      </div>
      <StepTraceList steps={reclamo.trazabilidad} label="Pasos del reclamo por los dos regímenes" />
    </section>
  )
}
