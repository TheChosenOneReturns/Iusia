import { useState, type ChangeEvent, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { ChevronDown, FileSpreadsheet } from 'lucide-react'

const controlStyle = 'wizard-control min-h-12 w-full min-w-0 rounded-lg border px-3 py-2 text-base text-slate-950'
export const secondaryButton = 'min-h-12 rounded-lg border border-slate-300 bg-paper px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500 hover:bg-slate-50 disabled:opacity-60'

interface FieldInfo {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
}

function FieldLabel({ id, label, required }: FieldInfo) {
  return (
    <label htmlFor={id} className="text-sm font-semibold text-slate-900">
      {label}{required && <span aria-hidden="true" className="text-teal-800"> *</span>}
    </label>
  )
}

function FieldMessages({ id, error, hint }: FieldInfo) {
  return (
    <>
      {hint && <p id={id + '-hint'} className="m-0 text-sm text-slate-600">{hint}</p>}
      {error && <p id={id + '-error'} className="m-0 text-sm font-medium text-rose-900">{error}</p>}
    </>
  )
}

function describedBy({ id, hint, error }: FieldInfo) {
  return [hint && id + '-hint', error && id + '-error'].filter(Boolean).join(' ') || undefined
}

type InputProps = FieldInfo & Pick<ComponentPropsWithoutRef<'input'>, 'inputMode' | 'type' | 'min' | 'step'> & {
  value: string
  onChange: (value: string) => void
}

export function CaseInput({ value, onChange, type = 'text', inputMode, min, step, ...info }: InputProps) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <FieldLabel {...info} />
      <input
        id={info.id} name={info.id} type={type} required={info.required}
        inputMode={inputMode} min={min} step={step} autoComplete="off"
        aria-invalid={Boolean(info.error)} aria-describedby={describedBy(info)}
        value={value} onChange={(event) => onChange(event.target.value)}
        className={controlStyle}
      />
      <FieldMessages {...info} />
    </div>
  )
}

type SelectProps<Key extends string> = FieldInfo & {
  /** Parcial para las opciones que dependen del caso, como la base de cada régimen especial. */
  options: Partial<Record<Key, string>>
  value: string
  onChange: (value: Key) => void
  emptyLabel?: string
}

export function CaseSelect<Key extends string>({ options, value, onChange, emptyLabel, ...info }: SelectProps<Key>) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <FieldLabel {...info} />
      <select
        id={info.id} name={info.id} required={info.required}
        aria-invalid={Boolean(info.error)} aria-describedby={describedBy(info)}
        value={value} onChange={(event) => onChange(event.target.value as Key)}
        className={controlStyle}
      >
        {emptyLabel && <option value="">{emptyLabel}</option>}
        {(Object.keys(options) as Key[]).map((key) => <option key={key} value={key}>{options[key]}</option>)}
      </select>
      <FieldMessages {...info} />
    </div>
  )
}

export function CsvInput({ id, label, columns, onImport, onBusy }: {
  id: string
  label: string
  columns: string
  onImport: (text: string) => number
  onBusy: (busy: boolean) => void
}) {
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState(false)

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return

    onBusy(true)
    setReading(true)
    setMessage('Leyendo el archivo…')
    setFailed(false)
    try {
      const text = await file.text()
      const count = onImport(text)
      setMessage(count === 1 ? 'Se agregó 1 fila. Revisala antes de seguir.' : 'Se agregaron ' + count + ' filas. Revisalas antes de seguir.')
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : 'No se pudo leer el archivo.')
    } finally {
      input.value = ''
      setReading(false)
      onBusy(false)
    }
  }

  return (
    <div className="csv-import">
      <span className="csv-import-icono" aria-hidden="true"><FileSpreadsheet size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <label htmlFor={id} className="text-sm font-semibold text-slate-900">{label}</label>
        <p id={id + '-columns'} className="m-0 text-xs text-slate-600">
          {columns} Coma o punto y coma como separador; las filas se suman a las que ya cargaste.
        </p>
      </div>
      <input
        id={id} name={id} type="file" accept=".csv,text/csv,text/plain" disabled={reading} onChange={readFile}
        aria-describedby={id + '-columns'}
        className="csv-import-input"
      />
      <p role="status" className={'csv-import-estado m-0 text-sm ' + (failed ? 'font-medium text-rose-900' : 'text-slate-700')}>{message}</p>
    </div>
  )
}

/**
 * Un grupo plegado que muestra su valor actual en el rótulo (DESIGN.md §10.2): «Régimen de jubilación · Régimen
 * general». Se abre solo cuando el valor deja de ser el habitual o hay un error, y quien lo abre lo deja abierto.
 */
export function FoldedField({ title, value, open, children }: {
  title: string
  value: string
  open: boolean
  children: ReactNode
}) {
  const [userOpen, setUserOpen] = useState(open)
  return (
    <details className="campo-opcional" open={open || userOpen} onToggle={(event) => setUserOpen(event.currentTarget.open)}>
      <summary className="campo-opcional-resumen">
        <span className="grid gap-0.5">
          <span className="font-semibold text-slate-900">{title}</span>
          <span className="text-xs text-slate-600">{value}</span>
        </span>
        <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
      </summary>
      <div className="grid min-w-0 gap-4 pt-3">{children}</div>
    </details>
  )
}
