import { useState } from 'react'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { formatPesos } from '../../lib/format'
import { criteria } from '../caso/caseLabels'

type Result = components['schemas']['HaberInicialResultado']
type Step = components['schemas']['Paso']
type Criterion = keyof typeof criteria

function showValue(step?: Step) {
  if (!step) return '—'
  return step.unidad === 'pesos' ? formatPesos(step.valor) : step.unidad === 'porcentaje' ? `${step.valor.replace('.', ',')} %` : step.valor
}

/**
 * Comparación paso a paso (DESIGN.md §8 y §11.1): la misma trazabilidad de los dos criterios, alineada por el
 * nombre del paso. Se comparan los textos que devuelve la API; no se resta ni se calcula nada. En móvil, un control
 * segmentado alterna los criterios y deja fija la columna del paso.
 */
export function ComparisonSteps({ primary, alternate, primaryCriterion, alternateCriterion }: {
  primary: Result
  alternate: Result
  primaryCriterion: Criterion
  alternateCriterion: Criterion
}) {
  const [view, setView] = useState<'primary' | 'alternate'>('primary')
  const [soloCambian, setSoloCambian] = useState(false)
  const byName = new Map(alternate.trazabilidad.map((step) => [step.paso, step]))
  const names = [...primary.trazabilidad.map(({ paso }) => paso), ...alternate.trazabilidad.map(({ paso }) => paso).filter((paso) => !primary.trazabilidad.some((step) => step.paso === paso))]
  const primaryByName = new Map(primary.trazabilidad.map((step) => [step.paso, step]))
  const differing = names.filter((name) => showValue(primaryByName.get(name)) !== showValue(byName.get(name))).length
  const visibleNames = soloCambian
    ? names.filter((name) => showValue(primaryByName.get(name)) !== showValue(byName.get(name)))
    : names
  const judicial = (criterion: Criterion) => criterion === 'judicial_isbic'

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-sm font-semibold text-slate-900">Paso a paso</h3>
          <p role="status" className="m-0 text-xs text-slate-600">
            {differing === 0 ? 'Todos los pasos dan lo mismo con los dos criterios.' : `${differing} de ${names.length} pasos cambian con el criterio.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {differing > 0 && differing < names.length && (
            <button
              type="button"
              className="wizard-filter-pill"
              aria-pressed={soloCambian}
              onClick={() => setSoloCambian((v) => !v)}
            >
              Solo los que cambian ({differing})
            </button>
          )}
          <div role="group" aria-label="Criterio que se muestra" className="segmented-group comparison-switch">
            <button type="button" className="segmented-btn" aria-pressed={view === 'primary'} onClick={() => setView('primary')}>
              {criteria[primaryCriterion]}
            </button>
            <button type="button" className="segmented-btn" aria-pressed={view === 'alternate'} onClick={() => setView('alternate')}>
              {criteria[alternateCriterion]}
            </button>
          </div>
        </div>
      </div>
      <div className="data-table-wrap print-scroll" role="region" aria-label="Pasos de los dos criterios" tabIndex={0}>
        <table className="data-table comparison-steps" data-view={view}>
          <caption className="sr-only">Trazabilidad de los dos criterios, paso por paso</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Paso</th>
              <th scope="col" className={`col-primary text-end ${judicial(primaryCriterion) ? 'text-judicial' : 'text-teal-950'}`}>{criteria[primaryCriterion]}</th>
              <th scope="col" className={`col-alternate text-end ${judicial(alternateCriterion) ? 'text-judicial' : 'text-teal-950'}`}>{criteria[alternateCriterion]}</th>
            </tr>
          </thead>
          <tbody>
            {visibleNames.map((name) => {
              const left = primaryByName.get(name)
              const right = byName.get(name)
              const changes = showValue(left) !== showValue(right)
              return (
                <tr key={name} data-changes={changes || undefined}>
                  <th scope="row" className="text-start font-medium text-slate-900">
                    {name}
                    {changes && <StatusPill tone="judicial" className="ms-2">Cambia</StatusPill>}
                  </th>
                  <td className="col-primary text-end tabular-amount whitespace-nowrap">{showValue(left)}</td>
                  <td className="col-alternate text-end tabular-amount whitespace-nowrap">{showValue(right)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
