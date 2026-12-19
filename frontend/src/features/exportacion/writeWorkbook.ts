import writeExcelFile, { type CellObject } from 'write-excel-file/browser'
import type { ReportSheet, WorkbookReport } from './reportData'

function bodyCell(value: ReportSheet['rows'][number][number]): CellObject {
  const style = { alignVertical: 'top', wrap: true } as const
  if (typeof value !== 'object') return { ...style, value }

  // Excel conserva hasta 15 dígitos significativos en celdas numéricas.
  const digits = value.decimal.replace(/\D/g, '').replace(/^0+/, '')
  const numeric = Number(value.decimal)
  if (/^-?\d+(?:\.\d+)?$/.test(value.decimal) && digits.length <= 15 && (numeric !== 0 || digits.length === 0)) {
    return { ...style, value: numeric, type: Number, format: value.format }
  }
  return { ...style, value: value.decimal, type: String }
}

export function workbookSheet(sheet: ReportSheet) {
  return {
    sheet: sheet.name,
    columns: sheet.widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    data: [
      sheet.headers.map((value): CellObject => ({
        value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: '#6B2FD6',
        alignVertical: 'center', height: 24, wrap: true,
      })),
      ...sheet.rows.map((row) => row.map(bodyCell)),
    ],
  }
}

export function writeWorkbook(report: WorkbookReport) {
  return writeExcelFile(report.sheets.map(workbookSheet)).toBlob()
}
