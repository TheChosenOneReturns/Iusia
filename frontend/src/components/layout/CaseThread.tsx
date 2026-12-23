import { AlertTriangle, Check, ChevronUp } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { caseStages, useCaseStages, useCaseStore, type CaseStage, type StageRecord } from '../../lib/caso/caseStore'
import { derechoDesactualizado, useResultadosDesactualizados } from '../../lib/caso/estadoBase'
import { mainPath, stageInfo, threadStages } from '../../lib/caso/caseThreadRoutes'
import { formatPeriodo } from '../../lib/format'
import { ShellLink } from './ShellLink'

const timeFormat = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function doneDetail(record: StageRecord) {
  const when = timeFormat.format(new Date(record.at))
  return record.versionDatos ? `${when} · datos de ${formatPeriodo(record.versionDatos)}` : when
}

/**
 * Hilo del caso (DESIGN.md §3.5): dock flotante compacto con el progreso de etapas y las acciones de guardado.
 * No obliga a un orden: al desplegarse muestra cada etapa hecha como enlace y destaca la siguiente natural.
 */
export function CaseThread({ pathname, vigente, actions }: {
  pathname: string
  /** `version_datos` vigente de /v1/salud: una etapa hecha con datos anteriores queda desactualizada (§3.7). */
  vigente?: string
  /** Acciones del caso junto al hilo, como guardar. */
  actions?: ReactNode
}) {
  const stages = useCaseStages()
  const baseDesactualizada = useResultadosDesactualizados()
  const derechoViejo = derechoDesactualizado(useCaseStore())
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
  const visible = threadStages(pathname, stages)
  const visibleKeys = visible.map(({ stage }) => stage)
  const current = visibleKeys.find((stage) => stageInfo[stage].routes.includes(pathname))
  const listRef = useRef<HTMLOListElement>(null)
  const rootRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const next = mainPath.find((stage) => visibleKeys.includes(stage) && !stages[stage] && stage !== current)
  const position = current ? visibleKeys.indexOf(current) + 1 : 0
  const doneCount = visibleKeys.filter((stage) => stages[stage]).length
  const labelOf = (stage: CaseStage) => visible.find((item) => item.stage === stage)?.label ?? stageInfo[stage].label
  const ratio = visibleKeys.length > 0 ? Math.max(doneCount > 0 ? doneCount : position, 1) / visibleKeys.length : 0
  const ringCircumference = 2 * Math.PI * 7

  return (
    <div className="case-bar no-print">
      <nav ref={rootRef} aria-label="Etapas del caso" className="case-thread" data-open={open || undefined}>
        <button
          type="button"
          className="case-thread-toggle"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((value) => !value)}
        >
          <svg className="case-thread-ring" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <circle className="case-thread-ring-track" cx="10" cy="10" r="7" />
            <circle
              className="case-thread-ring-fill"
              cx="10"
              cy="10"
              r="7"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - ratio)}
            />
          </svg>
          <span className="case-thread-toggle-label">
            {current ? <><span className="case-thread-rotulo">Etapa</span> {labelOf(current)}</> : `${doneCount} de ${visibleKeys.length} etapas`}
          </span>
          <ChevronUp aria-hidden="true" size={14} className="case-thread-chevron" />
        </button>
        <ol id={listId} ref={listRef} className="case-thread-list">
          {visibleKeys.map((stage) => {
            const record = stages[stage]
            const info = stageInfo[stage]
            const isCurrent = stage === current
            const state = record ? 'done' : isCurrent ? 'current' : 'pending'
            const target = record?.path ?? (stage === next ? info.path : undefined)
            const dataOutdated = Boolean(record?.versionDatos && vigente && record.versionDatos < vigente)
            const baseIssue = stage === 'derecho' ? derechoViejo : baseDesactualizada.find((item) => item.etapa === stage)?.motivo
            const outdated = dataOutdated || Boolean(baseIssue)
            const outdatedDetail = baseIssue ?? 'los datos oficiales cambiaron, conviene recalcular'
            const content = (
              <>
                <span className="case-thread-mark" aria-hidden="true">
                  {record && <Check size={12} strokeWidth={2.5} />}
                </span>
                <span className="case-thread-label">{labelOf(stage)}</span>
                {stage === next && <span className="case-thread-next">Siguiente</span>}
                {outdated && (
                  <span className="case-thread-outdated" title={outdatedDetail}>
                    <AlertTriangle aria-hidden="true" size={11} /> Desactualizado
                  </span>
                )}
                <span className="sr-only">
                  {record
                    ? ` (hecha el ${doneDetail(record)}${outdated ? `; ${outdatedDetail}` : ''})`
                    : baseIssue
                      ? ` (desactualizada; ${outdatedDetail})`
                      : isCurrent ? ' (en curso)' : ' (pendiente)'}
                </span>
              </>
            )
            return (
              <li
                key={stage}
                className="case-thread-item"
                data-state={state}
                data-next={stage === next || undefined}
                data-outdated={outdated || undefined}
                data-arrive={tracked.arrived.includes(stage) || undefined}
                title={record ? `Hecha el ${doneDetail(record)}` : undefined}
              >
                {/* Desde una pantalla de apoyo de la misma etapa (comparar regímenes, conciliar) se puede volver a la suya. */}
                {target && (!isCurrent || target !== pathname) ? (
                  <ShellLink to={target} className="case-thread-link" aria-current={isCurrent ? 'step' : undefined} onClick={() => setOpen(false)}>{content}</ShellLink>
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
