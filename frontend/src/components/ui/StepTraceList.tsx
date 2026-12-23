import '../../styles/resultados.css'
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
import type { components } from '../../api/schema'
import { formatDecimal } from '../../lib/format'
import { MoneyDisplay, NormBadge } from './TraceabilityPrimitives'
import { ValoresOficiales } from './ValoresOficiales'

interface StepTraceListProps {
  steps: readonly components['schemas']['Paso'][]
  /** Nombre de la lista, para cuando hay otra en la misma pantalla. */
  label?: string
}

export function StepTraceList({ steps, label = 'Pasos del cálculo' }: StepTraceListProps) {
  // v5: los pasos empiezan cerrados (nombre y valor a la vista); la fórmula y la norma, a un clic. Al imprimir se abren.
  const [openSteps, setOpenSteps] = useState<boolean[]>(() => steps.map(() => false))
  const normalizedOpen = steps.map((_, index) => openSteps[index] ?? false)
  const allOpen = normalizedOpen.every(Boolean)

  function toggleAll() {
    const next = !allOpen
    setOpenSteps(steps.map(() => next))
  }

  function setStepOpen(index: number, isOpen: boolean) {
    setOpenSteps((previous) => steps.map((_, idx) => (idx === index ? isOpen : previous[idx] ?? false)))
  }

  return (
    <div className="grid min-w-0 gap-2.5">
      {steps.length > 1 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600 tabular-amount">
            {steps.length} pasos normativos verificables · abrí uno para ver su fórmula, su norma y los valores que usó
          </span>
          <button
            type="button"
            aria-expanded={allOpen}
            onClick={toggleAll}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-paper px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 cursor-pointer"
          >
            {allOpen ? (
              <>
                <ChevronsDownUp aria-hidden="true" size={13} />
                <span>Contraer fórmulas</span>
              </>
            ) : (
              <>
                <ChevronsUpDown aria-hidden="true" size={13} />
                <span>Expandir fórmulas</span>
              </>
            )}
          </button>
        </div>
      )}

      <ol role="list" aria-label={label} className="grid gap-2.5 list-none p-0 m-0">
        {steps.map((step, index) => (
          <li key={`${step.paso}-${index}`} className="min-w-0">
            <details
              open={normalizedOpen[index]}
              onToggle={(event) => setStepOpen(index, event.currentTarget.open)}
              className="trace-details print-keep"
            >
              <summary className="trace-summary">
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChevronDown aria-hidden="true" size={15} className="trace-chevron" />
                  <span className="inline-grid size-6 shrink-0 place-items-center rounded-full bg-accent-bg text-xs font-semibold tabular-amount text-accent-text border border-accent/20">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="font-semibold text-slate-900">{step.paso}</span>
                </span>
                {step.unidad === 'pesos' ? (
                  <MoneyDisplay amount={step.valor} className="text-base" />
                ) : (
                  <span className="tabular-amount font-semibold text-slate-950">
                    {step.unidad === 'texto' ? step.valor : formatDecimal(step.valor)}{step.unidad === 'porcentaje' ? ' %' : step.unidad === 'anios' ? ' años' : ''}
                  </span>
                )}
              </summary>
              <div className="trace-body">
                <p className="m-0 font-mono text-xs text-slate-800 break-words">
                  {step.formula}
                </p>
                <div className="justify-self-start">
                  <NormBadge norma={step.norma} fuente={step.fuente} fuenteUrl={step.fuente_url} />
                </div>
                {step.insumos && <ValoresOficiales insumos={step.insumos} />}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </div>
  )
}
