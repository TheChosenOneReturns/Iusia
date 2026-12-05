import { AlertTriangle, Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { caseStages, useCaseStages, type CaseStage, type StageRecord } from '../../lib/caso/caseStore'
import { mainPath, stageInfo, threadStages } from '../../lib/caso/caseThreadRoutes'
import { formatPeriodo } from '../../lib/format'
import { ShellLink } from './ShellLink'

const timeFormat = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function doneDetail(record: StageRecord) {
  const when = timeFormat.format(new Date(record.at))
  return record.versionDatos ? `${when} · datos de ${formatPeriodo(record.versionDatos)}` : when
}

/**
 * Hilo del caso (DESIGN.md §3.5): qué etapas del expediente están hechas, dónde estoy y qué sigue. No obliga a un
 * orden: cada etapa hecha es un enlace y la siguiente natural se destaca. En móvil se despliega desde un chip.
 */
export function CaseThread({ pathname, vigente, actions }: {
  pathname: string
  /** `version_datos` vigente de /v1/salud: una etapa hecha con datos anteriores queda desactualizada (§3.7). */
  vigente?: string
  /** Acciones del caso junto al hilo, como guardar. */
  actions?: ReactNode
}) {
  const stages = useCaseStages()
  const [open, setOpen] = useState(false)
  // Momento C (DESIGN.md §9.7): las etapas que se completaron desde el render anterior dibujan su trazo una vez.
  // Al montar no hay llegadas: volver a una pantalla no repite la animación.
  const [tracked, setTracked] = useState<{ stages: typeof stages; arrived: CaseStage[] }>({ stages, arrived: [] })
  if (tracked.stages !== stages) {
    setTracked({
      stages,
      arrived: caseStages.filter((stage) => stages[stage] && tracked.stages[stage]?.at !== stages[stage]?.at),
    })
  }
  const listId = useId()
  const visible = threadStages(pathname, stages.haber?.path)
  const visibleKeys = visible.map(({ stage }) => stage)
  const current = visibleKeys.find((stage) => stageInfo[stage].routes.includes(pathname))
  const listRef = useRef<HTMLOListElement>(null)
  // En tablet el hilo es una sola línea que se desplaza: la etapa actual tiene que quedar a la vista sin mover la
  // página (scrollIntoView también desplazaría en vertical).
  useEffect(() => {
    const list = listRef.current
    const item = list?.querySelector<HTMLElement>('[aria-current="step"]')?.closest('li')
    if (!list || !item || list.scrollWidth <= list.clientWidth) return
    const start = item.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft
    if (start < list.scrollLeft || start + item.offsetWidth > list.scrollLeft + list.clientWidth * 0.85) {
      list.scrollLeft = Math.max(0, start - 16)
    }
  }, [pathname])
  const next = mainPath.find((stage) => visibleKeys.includes(stage) && !stages[stage] && stage !== current)
  const position = current ? visibleKeys.indexOf(current) + 1 : 0
  const doneCount = visibleKeys.filter((stage) => stages[stage]).length
  const labelOf = (stage: CaseStage) => visible.find((item) => item.stage === stage)?.label ?? stageInfo[stage].label

  return (
    <div className="case-bar no-print">
    <nav aria-label="Etapas del caso" className="case-thread" data-open={open || undefined}>
      <button type="button" className="case-thread-toggle" aria-expanded={open} aria-controls={listId}
        onClick={() => setOpen(!open)}>
        <span className="case-thread-toggle-label">
          {current ? `${labelOf(current)} · ${position} de ${visibleKeys.length}` : `${doneCount} de ${visibleKeys.length} etapas`}
        </span>
        <ChevronDown aria-hidden="true" size={15} className="case-thread-chevron" />
      </button>
      <ol id={listId} ref={listRef} className="case-thread-list">
        {visibleKeys.map((stage) => {
          const record = stages[stage]
          const info = stageInfo[stage]
          const isCurrent = stage === current
          const state = record ? 'done' : isCurrent ? 'current' : 'pending'
          const target = record?.path ?? (stage === next ? info.path : undefined)
          const outdated = Boolean(record?.versionDatos && vigente && record.versionDatos < vigente)
          const content = (
            <>
              <span className="case-thread-mark" aria-hidden="true">
                {record && <Check size={12} strokeWidth={2.5} />}
              </span>
              <span className="case-thread-label">{labelOf(stage)}</span>
              {stage === next && <span className="case-thread-next">Siguiente</span>}
              {outdated && (
                <span className="case-thread-outdated"><AlertTriangle aria-hidden="true" size={11} /> Desactualizado</span>
              )}
              <span className="sr-only">
                {record ? ` (hecha el ${doneDetail(record)}${outdated ? '; los datos oficiales cambiaron, conviene recalcular' : ''})` : isCurrent ? ' (en curso)' : ' (pendiente)'}
              </span>
            </>
          )
          return (
            <li key={stage} className="case-thread-item" data-state={state} data-next={stage === next || undefined}
              data-outdated={outdated || undefined}
              data-arrive={tracked.arrived.includes(stage) || undefined}
              title={record ? `Hecha el ${doneDetail(record)}` : undefined}>
              {target && !isCurrent ? (
                <ShellLink to={target} className="case-thread-link" onClick={() => setOpen(false)}>{content}</ShellLink>
              ) : (
                <span className="case-thread-link" aria-current={isCurrent ? 'step' : undefined}>{content}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
    {actions && <div className="case-bar-actions">{actions}</div>}
    </div>
  )
}
