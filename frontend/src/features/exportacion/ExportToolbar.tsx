import { Download, FolderOutput, Printer } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import type { WorkbookReport } from './reportData'
import { showToast } from '../../lib/toast'
import { useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import { downloadWorkbook } from './download'

const DeliveryPanel = lazy(() => import('./DeliveryPanel').then((m) => ({ default: m.DeliveryPanel })))

const button =
  'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-paper px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs hover:border-slate-400 hover:bg-slate-50 cursor-pointer aria-disabled:opacity-60 aria-disabled:cursor-not-allowed transition-colors'

export function ExportToolbar({ buildReport }: { buildReport: () => WorkbookReport }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const markStage = useMarkStage()
  const store = useCaseStore()
  const [panel, setPanel] = useState(false)
  /** Exportar o imprimir completa la etapa de entrega del hilo (DESIGN.md §3.5). La barra también vive fuera del router en las pruebas. */
  const delivered = () => markStage('entrega', window.location.pathname)

  async function download() {
    if (pending) return
    setPending(true)
    setError(false)
    try {
      const report = buildReport()
      await downloadWorkbook(report)
      showToast(`Planilla descargada: ${report.filename}`)
      delivered()
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="no-print grid gap-2">
      <div role="group" aria-label="Exportar informe" className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => { delivered(); window.print() }}>
          <Printer aria-hidden="true" size={15} className="shrink-0 text-teal-800" />
          Imprimir / Guardar PDF
        </button>
        <button type="button" className={button} aria-disabled={pending} onClick={() => void download()}>
          <Download aria-hidden="true" size={15} className="shrink-0 text-teal-800" />
          {pending ? 'Preparando Excel…' : 'Descargar Excel'}
        </button>
        {/* El panel necesita el caso: fuera de la app (pruebas de una pantalla) no aparece. */}
        {store && (
          <button type="button" className={button} onClick={() => setPanel(true)}>
            <FolderOutput aria-hidden="true" size={15} className="shrink-0 text-teal-800" />
            Entregar el expediente
          </button>
        )}
      </div>
      <p role="status" className={error ? 'm-0 text-sm text-danger font-medium' : 'sr-only'}>
        {error ? 'No pudimos crear la planilla. Volvé a intentar.' : ''}
      </p>
      {panel && (
        <Suspense fallback={null}>
          <DeliveryPanel buildReport={buildReport} onClose={() => setPanel(false)} />
        </Suspense>
      )}
    </div>
  )
}
