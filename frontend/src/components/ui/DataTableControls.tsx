import { Columns3, Rows3, Rows4, Search } from 'lucide-react'

export type TableDensity = 'comfortable' | 'compact'

export interface TableFilterOption {
  id: string
  label: string
  count?: number
}

interface DataTableControlsProps {
  summary: string
  filters?: readonly TableFilterOption[]
  activeFilter?: string
  onFilterChange?: (id: string) => void
  periodQuery?: string
  onPeriodQueryChange?: (value: string) => void
  showPeriodSearch?: boolean
  density: TableDensity
  onDensityChange: (density: TableDensity) => void
  /**
   * Interruptor para mostrar las columnas que la tabla esconde en pantallas
   * angostas. `level` indica desde qué prioridad se esconden (DESIGN.md §8.3).
   */
  columns?: { level: 'p2' | 'p3'; showAll: boolean; onChange: (showAll: boolean) => void }
}

export function DataTableControls({
  summary,
  filters,
  activeFilter,
  onFilterChange,
  periodQuery = '',
  onPeriodQueryChange,
  showPeriodSearch = false,
  density,
  onDensityChange,
  columns,
}: DataTableControlsProps) {
  return (
    <div className="table-toolbar no-print">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-live="polite" className="text-xs font-semibold text-slate-700 tabular-amount">{summary}</span>
        {filters && filters.length > 1 && onFilterChange && (
          <div role="group" aria-label="Filtrar filas de la vista" className="segmented-group">
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={activeFilter === filter.id}
                onClick={() => onFilterChange(filter.id)}
                className="segmented-btn"
              >
                <span>{filter.label}</span>
                {filter.count !== undefined && (
                  <span className="opacity-80 tabular-amount">({filter.count})</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {showPeriodSearch && onPeriodQueryChange && (
          <label className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-paper px-2.5 py-1 text-xs text-slate-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-800">
            <Search aria-hidden="true" size={13} className="shrink-0 text-slate-500" />
            <span className="sr-only">Filtrar por período</span>
            <input
              type="search"
              value={periodQuery}
              onChange={(event) => onPeriodQueryChange(event.target.value)}
              placeholder="Período (ej. 2026)"
              className="w-28 min-w-0 border-0 bg-transparent p-0 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none"
            />
          </label>
        )}

        {columns && (
          <button
            type="button"
            aria-pressed={columns.showAll}
            onClick={() => columns.onChange(!columns.showAll)}
            className="columns-toggle segmented-btn"
            data-level={columns.level}
          >
            <Columns3 aria-hidden="true" size={13} />
            <span>Todas las columnas</span>
          </button>
        )}

        <div role="group" aria-label="Densidad de tabla" className="segmented-group density-group">
          <button
            type="button"
            aria-pressed={density === 'comfortable'}
            onClick={() => onDensityChange('comfortable')}
            className="segmented-btn"
          >
            <Rows3 aria-hidden="true" size={13} />
            <span>Cómoda</span>
          </button>
          <button
            type="button"
            aria-pressed={density === 'compact'}
            onClick={() => onDensityChange('compact')}
            className="segmented-btn"
          >
            <Rows4 aria-hidden="true" size={13} />
            <span>Compacta</span>
          </button>
        </div>
      </div>
    </div>
  )
}
