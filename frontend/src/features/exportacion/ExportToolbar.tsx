import { Printer } from 'lucide-react'

export function ExportToolbar() {
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 min-h-9 cursor-pointer"
      >
        <Printer aria-hidden="true" className="size-4 text-teal-800 shrink-0" />
        <span>Imprimir vista / PDF</span>
      </button>
    </div>
  )
}
