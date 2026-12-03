import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import type { PayInput, ServiceInput } from './caseDraft'
import { secondaryButton } from './CaseFields'
import type { DocumentLine, HistoryDocument } from './documentHistory'

const fileLimit = 12
const uploadLimit = 25 * 1024 * 1024
const pdfPattern = /\.pdf$/i
const checkStyle = 'size-4 shrink-0 accent-primary'
const cell = 'border-b border-slate-200 px-2 py-2 text-start align-top'

function downloadCsv(kind: 'servicios' | 'remuneraciones', rows: string[][]) {
  const csv = rows.map((row) => row.join(';')).join('\r\n') + '\r\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'iusia-' + kind + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type Selection = { services: Set<number>; payments: Set<number> }
type Review = { document: HistoryDocument; selection: Selection }
type Group = keyof Selection

function pageNumber(file: File) {
  return Number(file.name.match(/(\d+)(?=\.[^.]+$)/)?.[1] ?? Infinity)
}

export function HistoryDocumentInput({ hasRows, onAdd }: {
  hasRows: boolean
  onAdd: (services: ServiceInput[], payments: PayInput[]) => void
}) {
  const [reading, setReading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [review, setReview] = useState<Review>()
  const reader = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const wantsFocus = useRef(false)

  useEffect(() => () => reader.current?.abort(), [])
  useEffect(() => {
    if (review && wantsFocus.current) {
      wantsFocus.current = false
      reviewHeading.current?.focus()
    }
  }, [review])

  async function readFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length === 0 || reader.current) return

    setError('')
    setMessage('')
    setReview(undefined)
    const pdfCount = files.filter((file) => file.type === 'application/pdf' || pdfPattern.test(file.name)).length
    if (pdfCount > 0 && files.length !== 1) {
      setError('Elegí un PDF por vez, o solo fotos del mismo documento.')
      return
    }
    if (files.length > fileLimit || files.reduce((total, file) => total + file.size, 0) > uploadLimit) {
      setError('Elegí hasta 12 fotos o un PDF, con un máximo de 25 MB en total.')
      return
    }

    // El selector del navegador no conserva el orden de selección en todos los equipos.
    if (files.every((file) => Number.isFinite(pageNumber(file)))) {
      files.sort((first, second) => pageNumber(first) - pageNumber(second))
    }
    const controller = new AbortController()
    reader.current = controller
    setReading(true)
    setMessage('Preparando la lectura…')
    try {
      const [{ readHistoryDocument }, { parseDocumentHistory }] = await Promise.all([
        import('./readHistoryDocument'),
        import('./documentHistory'),
      ])
      const lines: DocumentLine[] = []
      for (const [index, file] of files.entries()) {
        controller.signal.throwIfAborted()
        const prefix = files.length > 1 ? 'Foto ' + (index + 1) + ' de ' + files.length + '. ' : ''
        const pageLines = await readHistoryDocument(file, (status) => setMessage(prefix + status), controller.signal)
        lines.push(...pageLines.map((line) => ({ ...line, page: line.page + index })))
      }
      controller.signal.throwIfAborted()
      const document = parseDocumentHistory(lines)
      wantsFocus.current = true
      setReview({ document, selection: { services: new Set(), payments: new Set() } })
      setMessage('Lectura terminada.')
    } catch (cause) {
      if (controller.signal.aborted) {
        setMessage('Lectura cancelada.')
      } else {
        setMessage('')
        setError(cause instanceof Error ? cause.message : 'No pudimos leer este archivo.')
      }
    } finally {
      reader.current = null
      setReading(false)
    }
  }

  function select(group: Group, indices: number[], checked: boolean) {
    setReview((current) => {
      if (!current) return current
      const selected = new Set(current.selection[group])
      for (const index of indices) {
        if (checked) selected.add(index)
        else selected.delete(index)
      }
      return { ...current, selection: { ...current.selection, [group]: selected } }
    })
  }

  const selectedServices = review?.document.services.filter((_, index) => review.selection.services.has(index)).map(({ row }) => row) ?? []
  const selectedPayments = review?.document.payments.filter((_, index) => review.selection.payments.has(index)).map(({ row }) => row) ?? []
  const selectedCount = selectedServices.length + selectedPayments.length

  return (
    <section id="historia-laboral" aria-labelledby="historia-laboral-titulo"
      className="grid min-w-0 scroll-mt-5 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 sm:p-4">
      <div>
        <h3 id="historia-laboral-titulo" className="m-0 font-semibold">Importar Historia Laboral de ANSES</h3>
        <p id="historia-laboral-ayuda" className="mb-0 mt-1 text-sm text-slate-700">
          Elegí un PDF o fotos JPG, PNG o WebP del mismo documento. Si son varias fotos, numeralas por página.
          El archivo se lee en tu navegador. Después podés elegir qué filas agregar al borrador.
        </p>
      </div>
      <label htmlFor="historia-laboral-archivo" className="text-sm font-semibold text-slate-900">PDF o fotos de la Historia Laboral</label>
      <input ref={fileInput} id="historia-laboral-archivo" type="file" multiple disabled={reading} onChange={readFiles}
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        aria-describedby="historia-laboral-ayuda"
        className="w-full min-w-0 text-sm file:me-3 file:min-h-12 file:rounded-md file:border file:border-slate-500 file:bg-paper file:px-3 file:font-medium"
      />
      <p role="status" className="m-0 text-sm text-slate-700">{message}</p>
      {error && <p role="alert" className="m-0 font-medium text-rose-900">{error}</p>}
      {reading && <button type="button" className={secondaryButton} onClick={() => reader.current?.abort()}>Cancelar lectura</button>}
      {review && (
        <div className="grid min-w-0 gap-3">
          <h4 ref={reviewHeading} tabIndex={-1} className="m-0 font-bold">Revisá los datos reconocidos</h4>
          <p className="m-0 text-sm text-slate-700">
            {review.document.services.length} servicios y {review.document.payments.length} remuneraciones para revisar.
            Compará los datos con el original y seleccioná las filas que quieras agregar.
          </p>
          {hasRows && <p className="m-0 text-sm font-medium">El borrador ya tiene filas. Revisá que las seleccionadas no estén cargadas.</p>}
          {review.document.warnings.length > 0 && (
            <ul className="m-0 grid list-disc gap-1 rounded-lg border border-slate-300 py-2 ps-6 pe-3 text-sm text-slate-800">
              {review.document.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          )}
          {review.document.services.length + review.document.payments.length === 0 && (
            <p className="m-0 text-sm text-slate-700">Si el documento está borroso, probá con una foto más nítida. También podés usar la carga manual o el CSV.</p>
          )}
          {review.document.services.length > 0 && (
            <details className="min-w-0 rounded-lg border border-slate-200 bg-paper p-3">
              <summary className="cursor-pointer font-semibold">Servicios ({review.document.services.length})</summary>
              <p className="my-2 text-sm text-slate-700">Podés corregir fechas y confirmar aportes en el paso Servicios.</p>
              <label className="mb-2 flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className={checkStyle}
                  checked={review.selection.services.size === review.document.services.length}
                  onChange={(event) => select('services', review.document.services.map((_, index) => index), event.target.checked)} />
                Seleccionar todos los servicios
              </label>
              <div tabIndex={0} role="region" aria-label="Filas de servicios" className="max-h-80 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Servicios reconocidos en la Historia Laboral</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Elegir', 'Origen', 'Desde', 'Hasta', 'Aportes'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{review.document.services.map(({ page, label, row }, index) => (
                    <tr key={index}>
                      <td className={cell}><input type="checkbox" className={checkStyle} aria-label={'Seleccionar servicio ' + (index + 1)}
                        checked={review.selection.services.has(index)} onChange={(event) => select('services', [index], event.target.checked)} /></td>
                      <th scope="row" className={cell + ' font-medium'}>{label || 'Servicio'} <span className="block text-xs text-slate-600">Pág. {page}</span></th>
                      <td className={cell + ' whitespace-nowrap tabular-nums'}>{formatIsoDate(row.desde)}</td>
                      <td className={cell + ' whitespace-nowrap tabular-nums'}>{formatIsoDate(row.hasta)}</td>
                      <td className={cell}>{row.con_aportes ? 'Sí' : 'A confirmar'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
          {review.document.payments.length > 0 && (
            <details className="min-w-0 rounded-lg border border-slate-200 bg-paper p-3">
              <summary className="cursor-pointer font-semibold">Remuneraciones ({review.document.payments.length})</summary>
              <label className="my-2 flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className={checkStyle}
                  checked={review.selection.payments.size === review.document.payments.length}
                  onChange={(event) => select('payments', review.document.payments.map((_, index) => index), event.target.checked)} />
                Seleccionar todas las remuneraciones
              </label>
              <div tabIndex={0} role="region" aria-label="Filas de remuneraciones" className="max-h-80 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Remuneraciones imponibles para seguridad social (REM. IMP. SS)</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Elegir', 'Origen', 'Período', 'REM. IMP. SS'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{review.document.payments.map(({ page, label, row }, index) => (
                    <tr key={index}>
                      <td className={cell}><input type="checkbox" className={checkStyle} aria-label={'Seleccionar remuneración ' + (index + 1)}
                        checked={review.selection.payments.has(index)} onChange={(event) => select('payments', [index], event.target.checked)} /></td>
                      <th scope="row" className={cell + ' font-medium'}>{label || 'Remuneración'} <span className="block text-xs text-slate-600">Pág. {page}</span></th>
                      <td className={cell + ' whitespace-nowrap tabular-nums'}>{formatPeriodo(row.periodo)}</td>
                      <td className={cell + ' whitespace-nowrap tabular-nums'}>{formatPesos(row.monto)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
          {review.document.pending.length > 0 && (
            <details className="min-w-0 rounded-lg border border-slate-200 bg-paper p-3">
              <summary className="cursor-pointer font-semibold">Filas pendientes ({review.document.pending.length})</summary>
              <div tabIndex={0} role="region" aria-label="Filas pendientes" className="mt-2 max-h-64 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Filas que requieren revisión manual</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Página', 'Origen', 'Motivo'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{review.document.pending.map(({ page, label, reason }, index) => (
                    <tr key={index}>
                      <td className={cell + ' tabular-nums'}>{page}</td>
                      <th scope="row" className={cell + ' font-medium'}>{label}</th>
                      <td className={cell}>{reason}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={selectedCount === 0} className={secondaryButton} onClick={() => {
              onAdd(selectedServices, selectedPayments)
              setReview(undefined)
              fileInput.current?.focus()
              setMessage('Se agregaron ' + selectedServices.length + ' servicios y ' + selectedPayments.length + ' remuneraciones al borrador.')
            }}>Agregar la selección al caso</button>
            {selectedServices.length > 0 && <button type="button" className={secondaryButton} onClick={() => downloadCsv('servicios', [
              ['desde', 'hasta', 'tipo', 'con_aportes'],
              ...selectedServices.map((row) => [row.desde, row.hasta, row.tipo, row.con_aportes ? 'sí' : 'no']),
            ])}>Descargar CSV de servicios</button>}
            {selectedPayments.length > 0 && <button type="button" className={secondaryButton} onClick={() => downloadCsv('remuneraciones', [
              ['periodo', 'monto', 'tipo'],
              ...selectedPayments.map((row) => [row.periodo, row.monto, row.tipo]),
            ])}>Descargar CSV de remuneraciones</button>}
            <button type="button" className={secondaryButton} onClick={() => {
              setReview(undefined)
              fileInput.current?.focus()
              setMessage('Se descartó la vista previa.')
            }}>Descartar vista previa</button>
          </div>
        </div>
      )}
    </section>
  )
}
