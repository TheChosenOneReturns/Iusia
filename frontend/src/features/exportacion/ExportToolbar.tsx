import { Download, Printer } from 'lucide-react'
import { useState } from 'react'
import type { WorkbookReport } from './reportData'
import { showToast } from '../../lib/toast'
import { useMarkStage } from '../../lib/caso/caseStore'

const button =
  'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-paper px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs hover:border-slate-400 hover:bg-slate-50 cursor-pointer aria-disabled:opacity-60 aria-disabled:cursor-not-allowed transition-colors'

export function ExportToolbar({ buildReport }: { buildReport: () => WorkbookReport }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const markStage = useMarkStage()
  /** Exportar o imprimir completa la etapa de entrega del hilo (DESIGN.md §3.5). La barra también vive fuera del router en las pruebas. */
  const delivered = () => markStage('entrega', window.location.pathname)

  async function download() {
    if (pending) return
    setPending(true)
    setError(false)
    try {
      const report = buildReport()
      const { writeWorkbook } = await import('./writeWorkbook')
      const url = URL.createObjectURL(await writeWorkbook(report))
      const link = document.createElement('a')
      link.href = url
      link.download = report.filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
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
      </div>
      <p role="status" className={error ? 'm-0 text-sm text-danger font-medium' : 'sr-only'}>
        {error ? 'No pudimos crear la planilla. Volvé a intentar.' : ''}
      </p>
    </div>
  )
}
