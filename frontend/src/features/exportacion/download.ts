import type { WorkbookReport } from './reportData'

/** Genera la planilla y la descarga. La librería de Excel va en su propio chunk. */
export async function downloadWorkbook(report: WorkbookReport) {
  const { writeWorkbook } = await import('./writeWorkbook')
  const url = URL.createObjectURL(await writeWorkbook(report))
  const link = document.createElement('a')
  link.href = url
  link.download = report.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
