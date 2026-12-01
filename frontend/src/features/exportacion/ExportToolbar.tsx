import { Download, Printer } from 'lucide-react'
import { useState } from 'react'
import type { WorkbookReport } from './reportData'

const button = 'inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 aria-disabled:opacity-60'

export function ExportToolbar({ buildReport }: { buildReport: () => WorkbookReport }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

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
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="no-print grid gap-2">
      <div role="group" aria-label="Exportar informe" className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => window.print()}>
          <Printer aria-hidden="true" size={16} className="shrink-0 text-teal-800" />
          Imprimir / Guardar PDF
        </button>
        <button type="button" className={button} aria-disabled={pending} onClick={() => void download()}>
          <Download aria-hidden="true" size={16} className="shrink-0 text-teal-800" />
          {pending ? 'Preparando Excel…' : 'Descargar Excel'}
        </button>
      </div>
      <p role="status" className={error ? 'm-0 text-sm text-rose-900' : 'sr-only'}>
        {error ? 'No pudimos crear la planilla. Volvé a intentar.' : ''}
      </p>
    </div>
  )
}
