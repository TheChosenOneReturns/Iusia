import { ChevronDown, ChevronsDownUp, ChevronsUpDown, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import type { components } from '../../api/schema'
import { formatDecimal, formatIsoDate, formatPesos } from '../../lib/format'

export type MoneyWeight = 'normal' | 'medium' | 'semibold'

interface MoneyDisplayProps {
  amount: string | number
  weight?: MoneyWeight
  className?: string
}

const weightClasses: Record<MoneyWeight, string> = {
  normal: 'font-normal text-slate-700',
  medium: 'font-medium text-slate-900',
  semibold: 'font-semibold text-slate-950',
}

export function MoneyDisplay({ amount, weight = 'semibold', className = '' }: MoneyDisplayProps) {
  return (
    <span className={`tabular-amount ${weightClasses[weight]} ${className}`.trim()}>
      {formatPesos(amount)}
    </span>
  )
}

interface NormBadgeProps {
  norma: string
  fuente?: string
  fuenteUrl?: string
}

export function NormBadge({ norma, fuente, fuenteUrl }: NormBadgeProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-accent/25 bg-accent-bg px-2.5 py-1 text-xs font-medium text-accent-text min-h-6">
      <span className="font-semibold">{norma}</span>
      {fuenteUrl?.startsWith('https://') ? (
        <>
          <span aria-hidden="true" className="text-accent/70">·</span>
          <a className="inline-flex items-center gap-1 text-link underline hover:text-link-hover" href={fuenteUrl}>
            {fuente ?? 'Consultar fuente'}
            <ExternalLink aria-hidden="true" size={11} className="shrink-0" />
          </a>
        </>
      ) : fuente && <span className="text-accent-text">· {fuente}</span>}
    </span>
  )
}

type Insumo = components['schemas']['Insumo']

function valorDelInsumo({ valor, unidad }: Insumo) {
  if (unidad === 'pesos') return formatPesos(valor)
  return unidad === 'porcentaje' ? `${formatDecimal(valor)} %` : formatDecimal(valor)
}

/** Los valores de tabla que usó el paso (B-12): de qué CSV, fila y columna salió cada uno, con su norma. */
function StepInputs({ insumos }: { insumos: readonly Insumo[] }) {
  return (
    <div className="paso-insumos">
      <p className="m-0 text-xs font-semibold text-slate-700">Valores de tabla que usa</p>
      <ul role="list" className="m-0 grid list-none gap-2 p-0">
        {insumos.map((insumo) => (
          <li key={`${insumo.tabla}-${insumo.clave}-${insumo.campo}`} className="paso-insumo">
            <span className="paso-insumo-concepto">{insumo.concepto}</span>
            <span className="paso-insumo-valor tabular-amount">{valorDelInsumo(insumo)}</span>
            <span className="paso-insumo-origen">
              <span className="font-mono">{insumo.tabla}</span>, fila {insumo.clave}, columna <span className="font-mono">{insumo.campo}</span>
              {insumo.norma && (
                <>
                  {' · '}
                  {insumo.fuente_url?.startsWith('https://')
                    ? <a className="text-link underline hover:text-link-hover" href={insumo.fuente_url}>{insumo.norma}</a>
                    : insumo.norma}
                </>
              )}
              {insumo.publicado && ` · Boletín Oficial del ${formatIsoDate(insumo.publicado)}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

interface StepTraceListProps {
  steps: readonly components['schemas']['Paso'][]
}

export function StepTraceList({ steps }: StepTraceListProps) {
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
            {steps.length} pasos normativos verificables · abrí uno para ver su fórmula y su norma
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

      <ol role="list" aria-label="Pasos del cálculo" className="grid gap-2.5 list-none p-0 m-0">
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
                {step.insumos?.length ? <StepInputs insumos={step.insumos} /> : null}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </div>
  )
}
