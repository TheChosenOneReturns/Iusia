import '../../styles/formularios.css'
import { useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { ChevronDown, CircleHelp, FileSpreadsheet } from 'lucide-react'
import { DateInput } from '../../components/ui/DateInput'
import { MonthInput } from '../../components/ui/MonthInput'
import { controlStyle, describedBy, type FieldInfo } from './caseFieldInfo'

export const secondaryButton = 'min-h-12 rounded-lg border border-slate-300 bg-paper px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500 hover:bg-slate-50 disabled:opacity-60'

export function FieldLabel({ id, label, required, ayuda }: FieldInfo) {
  const [abierta, setAbierta] = useState(false)
  const rotulo = (
    <label id={ayuda && id + '-rotulo'} htmlFor={id} className="text-sm font-semibold text-slate-900">
      {label}{required && <span aria-hidden="true" className="text-accent"> *</span>}
    </label>
  )
  if (!ayuda) return rotulo
  return (
    <>
      <div className="campo-rotulo">
        {rotulo}
        {/* Se abre con un toque o con el teclado, y queda abierta: un globo que aparece al pasar el mouse no sirve en el teléfono. */}
        <button type="button" className="campo-ayuda-boton" aria-label="Qué cambia con este dato" aria-describedby={id + '-rotulo'}
          aria-expanded={abierta} aria-controls={abierta ? id + '-ayuda' : undefined} onClick={() => setAbierta(!abierta)}>
          <CircleHelp aria-hidden="true" size={16} strokeWidth={1.9} />
        </button>
      </div>
      {abierta && (
        <div id={id + '-ayuda'} className="campo-ayuda">
          <p className="m-0">{ayuda.efecto}</p>
          {ayuda.ejemplo && <p className="m-0"><strong>Ejemplo:</strong> {ayuda.ejemplo}</p>}
        </div>
      )}
    </>
  )
}

export function FieldMessages({ id, error, hint }: FieldInfo) {
  return (
    <>
      {hint && <p id={id + '-hint'} className="m-0 text-sm text-slate-600">{hint}</p>}
      {error && <p id={id + '-error'} className="m-0 text-sm font-medium text-rose-900">{error}</p>}
    </>
  )
}

type InputProps = FieldInfo & Pick<ComponentPropsWithoutRef<'input'>, 'inputMode' | 'type' | 'min' | 'step'> & {
  value: string
  onChange: (value: string) => void
}

export function CaseInput({ value, onChange, type = 'text', inputMode, min, step, ...info }: InputProps) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <FieldLabel {...info} />
      {type === 'date' ? (
        <DateInput
          id={info.id}
          label={info.label}
          value={value}
          onChange={onChange}
          required={info.required}
          min={typeof min === 'string' ? min : undefined}
          ariaInvalid={Boolean(info.error)}
          ariaDescribedBy={describedBy(info)}
          className={controlStyle}
        />
      ) : type === 'month' ? (
        <MonthInput
          id={info.id}
          label={info.label}
          value={value}
          onChange={onChange}
          required={info.required}
          min={typeof min === 'string' ? min : undefined}
          ariaInvalid={Boolean(info.error)}
          ariaDescribedBy={describedBy(info)}
          className={controlStyle}
        />
      ) : (
        <input
          id={info.id} name={info.id} type={type} required={info.required}
          inputMode={inputMode} min={min} step={step} autoComplete="off"
          aria-invalid={Boolean(info.error)} aria-describedby={describedBy(info)}
          value={value} onChange={(event) => onChange(event.target.value)}
          className={controlStyle}
        />
      )}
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
  /** Las opciones en grupos. Sin nombre, van sueltas. */
  groups?: { label?: string; keys: Key[] }[]
}

export function CaseSelect<Key extends string>({ options, value, onChange, emptyLabel, groups, ...info }: SelectProps<Key>) {
  const option = (key: Key) => <option key={key} value={key}>{options[key]}</option>
  return (
    <div className="grid min-w-0 content-start gap-1">
      <FieldLabel {...info} />
      <div className="campo-desplegable">
        <select
          id={info.id} name={info.id} required={info.required}
          aria-invalid={Boolean(info.error)} aria-describedby={describedBy(info)}
          value={value} onChange={(event) => onChange(event.target.value as Key)}
          className={controlStyle}
        >
          {emptyLabel && <option value="">{emptyLabel}</option>}
          {groups
            ? groups.map(({ label, keys }) => label ? <optgroup key={label} label={label}>{keys.map(option)}</optgroup> : keys.map(option))
            : (Object.keys(options) as Key[]).map(option)}
        </select>
        <ChevronDown aria-hidden="true" size={18} className="campo-desplegable-chevron" />
      </div>
      <FieldMessages {...info} />
    </div>
  )
}

/**
 * «Desde una planilla» (T-66): pegar filas copiadas de Excel o Google Sheets, o elegir un archivo CSV. Va plegado,
 * como una alternativa a la Historia Laboral y a la carga a mano: nadie tiene que armar ni descargar un archivo.
 */
export function PlanillaInput({ id, title = 'Desde una planilla', label, columns, example, onImport, onBusy }: {
  id: string
  /** Con más de una planilla en la misma pantalla, qué trae esta. */
  title?: string
  /** El rótulo del campo de archivo, por ejemplo «Elegir un archivo CSV de servicios». */
  label: string
  /** Qué columnas lleva, en orden. */
  columns: string
  /** Una fila de ejemplo para el campo de pegar. */
  example: string
  onImport: (text: string) => number
  onBusy: (busy: boolean) => void
}) {
  const [pasted, setPasted] = useState('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [reading, setReading] = useState(false)
  const pegar = useRef<HTMLTextAreaElement>(null)

  function agregarPegadas() {
    if (reading) return
    if (!pasted.trim()) {
      setFailed(true)
      setMessage('Primero pegá las filas en el recuadro.')
      pegar.current?.focus()
      return
    }
    if (importText(pasted)) setPasted('')
  }

  function importText(text: string) {
    setFailed(false)
    try {
      const count = onImport(text)
      setMessage(count === 1 ? 'Se agregó 1 fila. Revisala antes de seguir.' : 'Se agregaron ' + count + ' filas. Revisalas antes de seguir.')
      return true
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : 'No se pudo leer la planilla.')
      return false
    }
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    onBusy(true)
    setReading(true)
    setMessage('Leyendo el archivo…')
    try {
      importText(await file.text())
    } catch {
      setFailed(true)
      setMessage('No se pudo leer el archivo.')
    } finally {
      input.value = ''
      setReading(false)
      onBusy(false)
    }
  }

  return (
    <details className="campo-opcional planilla">
      <summary className="campo-opcional-resumen">
        <span className="planilla-icono" aria-hidden="true"><FileSpreadsheet size={18} strokeWidth={1.75} /></span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-semibold text-slate-900">{title}</span>
          <span className="text-xs text-slate-600">Pegá filas copiadas de Excel o Google Sheets, o elegí un archivo CSV.</span>
        </span>
        <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
      </summary>
      <div className="grid min-w-0 gap-3 pt-3">
        <p id={id + '-columnas'} className="m-0 text-sm text-slate-700">
          {columns} El encabezado es opcional: sin él, las columnas van en ese orden. Las filas se suman a las que ya cargaste.
        </p>
        <div className="grid min-w-0 gap-1">
          <label htmlFor={id + '-pegar'} className="text-sm font-semibold text-slate-900">Pegá las filas</label>
          <textarea ref={pegar} id={id + '-pegar'} name={id + '-pegar'} rows={4} value={pasted} spellCheck={false}
            aria-describedby={id + '-columnas'} placeholder={example}
            className="wizard-control planilla-pegar w-full min-w-0 rounded-lg border px-3 py-2 text-slate-950"
            onChange={(event) => setPasted(event.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={secondaryButton} aria-disabled={reading} onClick={agregarPegadas}>
            Agregar las filas pegadas
          </button>
          <span className="text-sm text-slate-600">o</span>
          <label className="planilla-archivo">
            <span className="text-sm font-semibold">{label}</span>
            <input id={id} name={id} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" disabled={reading}
              aria-describedby={id + '-columnas'} className="planilla-archivo-input" onChange={readFile} />
          </label>
        </div>
        <p role="status" className={'planilla-estado m-0 text-sm ' + (failed ? 'font-medium text-rose-900' : 'text-slate-700')}>{message}</p>
      </div>
    </details>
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
