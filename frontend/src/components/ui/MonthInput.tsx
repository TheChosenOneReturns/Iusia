import '../../styles/fechas.css'
import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import { useCallback, useId, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  MONTHS,
  MONTHS_SHORT,
  QUICK_DECADES,
  pad2,
  todayParts,
  useCalendarPopoverLifecycle,
} from './calendarHelpers'

type ViewMode = 'meses' | 'anios'

interface MonthParts {
  year: number
  month: number
}

const ISO_MONTH_RE = /^(\d{4})-(\d{2})$/

function parseIsoMonth(iso: string): MonthParts | null {
  const match = ISO_MONTH_RE.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  if (month < 0 || month > 11) return null
  return { year, month }
}

function toIsoMonth(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month + 1)}`
}

function normalizeMinMonth(min?: string): string | undefined {
  if (!min) return undefined
  const prefix = min.trim().slice(0, 7)
  return ISO_MONTH_RE.test(prefix) ? prefix : undefined
}

function formatReadableMonth(iso: string): string {
  const parsed = parseIsoMonth(iso)
  if (!parsed) return 'Sin período seleccionado'
  return `${MONTHS[parsed.month]} ${parsed.year}`
}

function initialYearTarget(value: string): number {
  return parseIsoMonth(value)?.year ?? todayParts().year
}

export interface MonthInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  min?: string
  ariaLabel?: string
  ariaInvalid?: boolean
  ariaDescribedBy?: string
  className?: string
  rootClassName?: string
}

/**
 * Selector de período mensual (`AAAA-MM`) con calendario temático Iusia (vista de meses y décadas).
 * Conserva un `<input type="month">` real accesible para mantener compatibilidad directa con teclado,
 * lectores de pantalla y validaciones de contrato.
 */
export function MonthInput({
  id,
  label,
  value,
  onChange,
  required,
  min,
  ariaLabel,
  ariaInvalid,
  ariaDescribedBy,
  className,
  rootClassName,
}: MonthInputProps) {
  const dialogId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const initialYear = initialYearTarget(value)
  const [open, setOpen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('meses')
  const [viewYear, setViewYear] = useState(initialYear)
  const [yearPageStart, setYearPageStart] = useState(() => Math.floor(initialYear / 10) * 10)
  const [prevValue, setPrevValue] = useState(value)

  // Sincroniza el año visible si el período cambia desde afuera (teclado, cálculo previo o importación).
  if (prevValue !== value) {
    setPrevValue(value)
    if (open) {
      const next = parseIsoMonth(value)
      if (next) {
        setViewYear(next.year)
        setYearPageStart(Math.floor(next.year / 10) * 10)
      }
    }
  }

  const openPopover = useCallback((focusBody: boolean) => {
    const targetYear = initialYearTarget(value)
    setViewYear(targetYear)
    setYearPageStart(Math.floor(targetYear / 10) * 10)
    setViewMode('meses')
    setOpen(true)
    if (focusBody) {
      requestAnimationFrame(() => {
        popoverRef.current?.querySelector<HTMLButtonElement>('[data-autofoco]')?.focus()
      })
    }
  }, [value])

  const closePopover = useCallback((restoreTarget: 'button' | 'input' | null) => {
    setOpen(false)
    if (restoreTarget === 'button') buttonRef.current?.focus()
    if (restoreTarget === 'input') inputRef.current?.focus()
  }, [])

  const handleEscape = useCallback(() => {
    if (viewMode !== 'meses') {
      setViewMode('meses')
    } else {
      closePopover('button')
    }
  }, [viewMode, closePopover])

  const handleOutsideClick = useCallback(() => {
    closePopover(null)
  }, [closePopover])

  useCalendarPopoverLifecycle({
    open,
    rootRef,
    popoverRef,
    layoutDeps: [viewMode, viewYear],
    onEscape: handleEscape,
    onOutsideClick: handleOutsideClick,
  })

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === ' ' || event.key === 'F4' || (event.altKey && event.key === 'ArrowDown')) {
      event.preventDefault()
      if (open) closePopover(null)
      else openPopover(true)
    }
  }

  function stepPrev() {
    if (viewMode === 'meses') {
      setViewYear((y) => y - 1)
    } else {
      setYearPageStart((start) => start - 12)
    }
  }

  function stepNext() {
    if (viewMode === 'meses') {
      setViewYear((y) => y + 1)
    } else {
      setYearPageStart((start) => start + 12)
    }
  }

  function pickMonth(iso: string) {
    onChange(iso)
    closePopover('input')
  }

  const today = todayParts()
  const todayMonthStr = toIsoMonth(today.year, today.month)
  const minMonth = normalizeMinMonth(min)
  const thisMonthDisabled = Boolean(minMonth && todayMonthStr < minMonth)
  const parsedValue = parseIsoMonth(value)
  const yearsGrid = open && viewMode === 'anios'
    ? Array.from({ length: 12 }, (_, index) => yearPageStart + index)
    : []

  const autofocoMonthIndex = open && viewMode === 'meses'
    ? (parsedValue?.year === viewYear ? parsedValue.month : undefined)
      ?? (today.year === viewYear && !thisMonthDisabled ? today.month : undefined)
      ?? MONTHS_SHORT.findIndex((_, index) => !minMonth || toIsoMonth(viewYear, index) >= minMonth)
    : -1

  const prevAriaLabel = viewMode === 'meses' ? 'Año anterior' : 'Década anterior'
  const nextAriaLabel = viewMode === 'meses' ? 'Año siguiente' : 'Década siguiente'

  return (
    <div ref={rootRef} className={`fecha-campo-raiz ${rootClassName ?? ''}`.trim()} data-open={open || undefined} data-mes-vacio={value === '' || undefined}>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type="month"
        required={required}
        min={min}
        autoComplete="off"
        aria-label={ariaLabel}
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
        aria-label="Abrir selector de período"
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
                className="calendario-titulo-pill tabular-amount"
                aria-pressed={viewMode === 'anios'}
                onClick={() => {
                  setYearPageStart(Math.floor(viewYear / 10) * 10)
                  setViewMode((mode) => (mode === 'anios' ? 'meses' : 'anios'))
                }}
              >
                {viewYear}
              </button>
            </div>

            <button type="button" className="calendario-nav-btn" aria-label={nextAriaLabel} onClick={stepNext}>
              <ChevronRight aria-hidden="true" size={16} strokeWidth={2.1} />
            </button>
          </div>

          {viewMode === 'meses' && (
            <div className="calendario-cuerpo">
              <div className="calendario-cuadricula-grande">
                {MONTHS_SHORT.map((name, monthIndex) => {
                  const iso = toIsoMonth(viewYear, monthIndex)
                  const selected = value === iso
                  const isCurrentMonth = iso === todayMonthStr
                  const disabled = Boolean(minMonth && iso < minMonth)
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={disabled}
                      data-autofoco={monthIndex === autofocoMonthIndex || undefined}
                      aria-label={`${MONTHS[monthIndex]} de ${viewYear}`}
                      aria-pressed={selected}
                      aria-current={isCurrentMonth ? 'date' : undefined}
                      className="calendario-opcion-grande"
                      onClick={() => pickMonth(iso)}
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
            <span className="calendario-resumen">{formatReadableMonth(value)}</span>
            <div className="calendario-acciones">
              {value && (
                <button
                  type="button"
                  className="calendario-pie-btn"
                  aria-label="Limpiar período"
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
                disabled={thisMonthDisabled}
                className="calendario-pie-btn is-hoy"
                onClick={() => pickMonth(todayMonthStr)}
              >
                Este mes
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
