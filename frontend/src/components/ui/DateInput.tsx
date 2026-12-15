import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

type ViewMode = 'dias' | 'meses' | 'anios'

interface DateParts {
  year: number
  month: number
  day: number
}

interface DayCell {
  iso: string
  day: number
  inMonth: boolean
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const
const MONTHS_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const
const QUICK_DECADES = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020] as const

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

function parseIsoDate(iso: string): DateParts | null {
  const match = ISO_DATE_RE.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) {
    return null
  }
  return { year, month, day }
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month + 1)}-${pad2(day)}`
}

function todayParts(): DateParts {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() }
}

function formatReadableDate(iso: string): string {
  const parsed = parseIsoDate(iso)
  if (!parsed) return 'Sin fecha seleccionada'
  return `${parsed.day} ${MONTHS_SHORT[parsed.month].toLowerCase()} ${parsed.year}`
}

function buildMonthGrid(year: number, month: number): DayCell[] {
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7
  const prevMonth = month === 0 ? 11 : month - 1
  const prevYear = month === 0 ? year - 1 : year
  const prevTotalDays = daysInMonth(prevYear, prevMonth)
  const currentTotalDays = daysInMonth(year, month)
  const nextMonth = month === 11 ? 0 : month + 1
  const nextYear = month === 11 ? year + 1 : year

  const cells: DayCell[] = []
  for (let i = firstWeekday - 1; i >= 0; i -= 1) {
    const day = prevTotalDays - i
    cells.push({ iso: toIsoDate(prevYear, prevMonth, day), day, inMonth: false })
  }
  for (let day = 1; day <= currentTotalDays; day += 1) {
    cells.push({ iso: toIsoDate(year, month, day), day, inMonth: true })
  }
  const trailing = 42 - cells.length
  for (let day = 1; day <= trailing; day += 1) {
    cells.push({ iso: toIsoDate(nextYear, nextMonth, day), day, inMonth: false })
  }
  return cells
}

function initialCalendarTarget(value: string, id: string): { year: number; month: number } {
  const parsed = parseIsoDate(value)
  if (parsed) return { year: parsed.year, month: parsed.month }
  const today = todayParts()
  if (id.toLowerCase().includes('nacimiento')) {
    return { year: today.year - 62, month: 0 }
  }
  return { year: today.year, month: today.month }
}

export interface DateInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  min?: string
  ariaInvalid?: boolean
  ariaDescribedBy?: string
  className?: string
}

/**
 * Selector de fecha con calendario propio de Iusia (vista de días, meses y décadas).
 * Conserva un `<input type="date">` accesible con formato ISO `YYYY-MM-DD` para compatibilidad
 * directa con teclados, lectores de pantalla y validaciones existentes.
 */
export function DateInput({
  id,
  label,
  value,
  onChange,
  required,
  min,
  ariaInvalid,
  ariaDescribedBy,
  className,
}: DateInputProps) {
  const dialogId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const initial = initialCalendarTarget(value, id)
  const [open, setOpen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('dias')
  const [viewYear, setViewYear] = useState(initial.year)
  const [viewMonth, setViewMonth] = useState(initial.month)
  const [yearPageStart, setYearPageStart] = useState(() => Math.floor(initial.year / 10) * 10)
  const [prevValue, setPrevValue] = useState(value)

  // Sincroniza la vista si el valor cambia externamente (por ejemplo, al escribir en el input o importar un PDF).
  if (prevValue !== value) {
    setPrevValue(value)
    if (open) {
      const next = parseIsoDate(value)
      if (next) {
        setViewYear(next.year)
        setViewMonth(next.month)
        setYearPageStart(Math.floor(next.year / 10) * 10)
      }
    }
  }

  const openPopover = useCallback((focusBody: boolean) => {
    const target = initialCalendarTarget(value, id)
    setViewYear(target.year)
    setViewMonth(target.month)
    setYearPageStart(Math.floor(target.year / 10) * 10)
    setViewMode('dias')
    setOpen(true)
    if (focusBody) {
      requestAnimationFrame(() => {
        popoverRef.current?.querySelector<HTMLButtonElement>('[data-autofoco]')?.focus()
      })
    }
  }, [value, id])

  const closePopover = useCallback((restoreTarget: 'button' | 'input' | null) => {
    setOpen(false)
    if (restoreTarget === 'button') buttonRef.current?.focus()
    if (restoreTarget === 'input') inputRef.current?.focus()
  }, [])

  // Posiciona el popover respecto al campo usando el viewport y cambia hacia arriba si falta lugar abajo.
  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const root = rootRef.current
      const popover = popoverRef.current
      if (!root || !popover) return
      const box = root.getBoundingClientRect()
      const popWidth = popover.offsetWidth || 328
      const popHeight = popover.offsetHeight || 356
      const spaceBelow = window.innerHeight - box.bottom
      const spaceAbove = box.top
      const placement = spaceBelow < popHeight + 12 && spaceAbove > spaceBelow ? 'top' : 'bottom'
      const rawTop = placement === 'top' ? box.top - popHeight - 8 : box.bottom + 8
      const maxTop = Math.max(12, window.innerHeight - popHeight - 12)
      const maxLeft = Math.max(12, window.innerWidth - popWidth - 12)
      const top = Math.max(12, Math.min(rawTop, maxTop))
      const left = Math.max(12, Math.min(box.left, maxLeft))
      popover.style.top = `${top}px`
      popover.style.left = `${left}px`
      popover.dataset.placement = placement
    }

    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open, viewMode, viewYear, viewMonth])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      closePopover(null)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (viewMode !== 'dias') {
        setViewMode('dias')
      } else {
        closePopover('button')
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, viewMode, closePopover])

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === ' ' || event.key === 'F4' || (event.altKey && event.key === 'ArrowDown')) {
      event.preventDefault()
      if (open) closePopover(null)
      else openPopover(true)
    }
  }

  function stepPrev() {
    if (viewMode === 'dias') {
      if (viewMonth === 0) {
        setViewMonth(11)
        setViewYear((y) => y - 1)
      } else {
        setViewMonth((m) => m - 1)
      }
    } else if (viewMode === 'meses') {
      setViewYear((y) => y - 1)
    } else {
      setYearPageStart((start) => start - 12)
    }
  }

  function stepNext() {
    if (viewMode === 'dias') {
      if (viewMonth === 11) {
        setViewMonth(0)
        setViewYear((y) => y + 1)
      } else {
        setViewMonth((m) => m + 1)
      }
    } else if (viewMode === 'meses') {
      setViewYear((y) => y + 1)
    } else {
      setYearPageStart((start) => start + 12)
    }
  }

  function pickDate(iso: string) {
    onChange(iso)
    closePopover('input')
  }

  const today = todayParts()
  const todayStr = toIsoDate(today.year, today.month, today.day)
  const cells = viewMode === 'dias' ? buildMonthGrid(viewYear, viewMonth) : []
  const yearsGrid = viewMode === 'anios'
    ? Array.from({ length: 12 }, (_, index) => yearPageStart + index)
    : []
  const prevAriaLabel = viewMode === 'dias' ? 'Mes anterior' : viewMode === 'meses' ? 'Año anterior' : 'Década anterior'
  const nextAriaLabel = viewMode === 'dias' ? 'Mes siguiente' : viewMode === 'meses' ? 'Año siguiente' : 'Década siguiente'
  const todayDisabled = Boolean(min && todayStr < min)

  return (
    <div ref={rootRef} className="fecha-campo-raiz" data-open={open || undefined}>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type="date"
        required={required}
        min={min}
        autoComplete="off"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onClick={() => {
          if (!open) openPopover(false)
        }}
        onKeyDown={handleInputKeyDown}
        className={`${className ?? ''} fecha-campo-input`.trim()}
      />
      <button
        ref={buttonRef}
        type="button"
        className="fecha-campo-btn"
        aria-label="Abrir calendario"
        title={`Calendario de ${label}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? dialogId : undefined}
        onClick={() => (open ? closePopover(null) : openPopover(true))}
      >
        <CalendarDays aria-hidden="true" size={17} strokeWidth={1.85} />
      </button>

      {open && createPortal(
        <div
          ref={popoverRef}
          id={dialogId}
          role="dialog"
          aria-modal="false"
          aria-label={`Calendario de ${label}`}
          className="calendario-popover"
          data-placement="bottom"
        >
          <div className="calendario-cabecera">
            <button type="button" className="calendario-nav-btn" aria-label={prevAriaLabel} onClick={stepPrev}>
              <ChevronLeft aria-hidden="true" size={16} strokeWidth={2.1} />
            </button>

            <div className="calendario-titulo">
              <button
                type="button"
                className="calendario-titulo-pill"
                aria-pressed={viewMode === 'meses'}
                onClick={() => setViewMode((mode) => (mode === 'meses' ? 'dias' : 'meses'))}
              >
                {MONTHS[viewMonth]}
              </button>
              <button
                type="button"
                className="calendario-titulo-pill"
                aria-pressed={viewMode === 'anios'}
                onClick={() => {
                  setYearPageStart(Math.floor(viewYear / 10) * 10)
                  setViewMode((mode) => (mode === 'anios' ? 'dias' : 'anios'))
                }}
              >
                {viewYear}
              </button>
            </div>

            <button type="button" className="calendario-nav-btn" aria-label={nextAriaLabel} onClick={stepNext}>
              <ChevronRight aria-hidden="true" size={16} strokeWidth={2.1} />
            </button>
          </div>

          {viewMode === 'dias' && (
            <div className="calendario-cuerpo">
              <div className="calendario-semana" aria-hidden="true">
                {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="calendario-dias">
                {cells.map((cell) => {
                  const selected = value === cell.iso
                  const isToday = cell.iso === todayStr
                  const disabled = Boolean(min && cell.iso < min)
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={disabled}
                      data-outside={!cell.inMonth || undefined}
                      data-autofoco={selected || (isToday && cell.inMonth) || (cell.inMonth && cell.day === 1) || undefined}
                      aria-label={`${cell.day} de ${MONTHS[parseIsoDate(cell.iso)?.month ?? viewMonth]} de ${parseIsoDate(cell.iso)?.year ?? viewYear}`}
                      aria-pressed={selected}
                      aria-current={isToday ? 'date' : undefined}
                      className="calendario-dia"
                      onClick={() => pickDate(cell.iso)}
                    >
                      {cell.day}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {viewMode === 'meses' && (
            <div className="calendario-cuerpo">
              <div className="calendario-cuadricula-grande">
                {MONTHS_SHORT.map((name, monthIndex) => {
                  const selected = viewMonth === monthIndex
                  return (
                    <button
                      key={name}
                      type="button"
                      data-autofoco={selected || undefined}
                      aria-pressed={selected}
                      className="calendario-opcion-grande"
                      onClick={() => {
                        setViewMonth(monthIndex)
                        setViewMode('dias')
                      }}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {viewMode === 'anios' && (
            <div className="calendario-cuerpo grid gap-2.5">
              <div className="calendario-decadas" role="group" aria-label="Atajos por década">
                {QUICK_DECADES.map((decade) => {
                  const active = yearPageStart <= decade + 9 && yearPageStart + 11 >= decade
                  return (
                    <button
                      key={decade}
                      type="button"
                      aria-pressed={active}
                      className="calendario-decada-chip"
                      onClick={() => setYearPageStart(decade)}
                    >
                      {decade}s
                    </button>
                  )
                })}
              </div>
              <div className="calendario-cuadricula-grande">
                {yearsGrid.map((year) => {
                  const selected = year === viewYear
                  return (
                    <button
                      key={year}
                      type="button"
                      data-autofoco={selected || year === yearPageStart || undefined}
                      aria-pressed={selected}
                      className="calendario-opcion-grande tabular-amount"
                      onClick={() => {
                        setViewYear(year)
                        setViewMode('meses')
                      }}
                    >
                      {year}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="calendario-pie">
            <span className="calendario-resumen">{formatReadableDate(value)}</span>
            <div className="calendario-acciones">
              {value && (
                <button
                  type="button"
                  className="calendario-pie-btn"
                  aria-label="Limpiar fecha"
                  onClick={() => {
                    onChange('')
                    closePopover('input')
                  }}
                >
                  <RotateCcw aria-hidden="true" size={13} />
                  <span>Limpiar</span>
                </button>
              )}
              <button
                type="button"
                disabled={todayDisabled}
                className="calendario-pie-btn is-hoy"
                onClick={() => pickDate(todayStr)}
              >
                Hoy
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
