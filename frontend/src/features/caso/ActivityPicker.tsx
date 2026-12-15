import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, PencilLine } from 'lucide-react'
import { coincide } from '../../lib/buscar'
import { controlStyle, describedBy, type FieldInfo } from './caseFieldInfo'
import { FieldLabel, FieldMessages } from './CaseFields'
import { bySector, searchText } from './activitySectors'
import {
  activityLabels, activityRequirements, admitsSex, manualActivity, sexLimit, type ActivityChoice, type ActivityDetail,
} from './differentialRegime'

type Choice = Exclude<ActivityChoice, ''>

const manualLabel = 'Otra actividad: cargar la edad y los años de su norma'

/**
 * El selector de la actividad de tareas penosas (T-123): 27 actividades agrupadas por rubro, con un buscador por tarea,
 * rubro o norma. Es un combobox con lista: se escribe en el mismo campo, se recorre con las flechas y se elige con Enter.
 * «Otra actividad» queda siempre a la vista, también cuando la búsqueda no encuentra nada.
 */
export function ActivityPicker({ activities, sex, choice, onChoice, ...info }: FieldInfo & {
  activities: readonly ActivityDetail[]
  sex: string
  choice: ActivityChoice
  onChoice: (choice: Choice) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState<Choice>()
  const listId = useId()
  const list = useRef<HTMLDivElement>(null)

  const matches = activities.filter((activity) => coincide(searchText(activity), query))
  const groups = bySector(matches)
  // El orden de la pantalla, que es el que recorren las flechas. Una actividad que no admite al afiliado no se elige.
  const options: Choice[] = [
    ...groups.flatMap((group) => group.activities.filter((activity) => admitsSex(activity, sex)).map(({ codigo }) => codigo)),
    manualActivity,
  ]
  const current = active && options.includes(active) ? active : undefined
  const selectedLabel = choice === '' ? '' : choice === manualActivity ? 'Otra actividad' : activityLabels[choice]
  const optionId = (option: Choice) => `${listId}-${option}`

  useLayoutEffect(() => {
    if (open && current) {
      document.getElementById(`${listId}-${current}`)?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [open, current, listId])

  // Como el calendario: si abajo no entra y arriba sí, la lista abre hacia arriba. Si no entra en ninguno, la página baja.
  useLayoutEffect(() => {
    const panel = list.current
    const field = panel?.parentElement
    if (!open || !panel || !field) return
    const box = field.getBoundingClientRect()
    const height = panel.offsetHeight + 16
    const pageEnd = field.closest('main')?.getBoundingClientRect().bottom ?? window.innerHeight
    const below = Math.min(window.innerHeight, pageEnd) - box.bottom
    panel.dataset.placement = below < height && box.top > height + 72 ? 'top' : 'bottom'
    if (panel.dataset.placement === 'bottom') panel.scrollIntoView?.({ block: 'nearest' })
  }, [open])

  function show() {
    if (open) return
    setQuery('')
    setActive(choice || undefined)
    setOpen(true)
  }

  function choose(option: Choice) {
    onChoice(option)
    setOpen(false)
  }

  function move(step: 1 | -1) {
    const index = current ? options.indexOf(current) : step === 1 ? -1 : 0
    setActive(options[(index + step + options.length) % options.length])
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (open) move(event.key === 'ArrowDown' ? 1 : -1)
      else show()
    } else if (event.key === 'Enter' && open) {
      // Con la lista abierta, Enter elige: no manda el formulario.
      event.preventDefault()
      if (current) choose(current)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    }
  }

  const option = (value: Choice, disabled = false) => ({
    id: optionId(value),
    role: 'option',
    'aria-selected': value === choice,
    'aria-disabled': disabled || undefined,
    'data-active': value === current || undefined,
    className: 'actividad-opcion',
    onPointerMove: disabled ? undefined : () => setActive(value),
    onClick: disabled ? undefined : () => choose(value),
  })

  return (
    <div className="grid min-w-0 content-start gap-1">
      <FieldLabel {...info} />
      <div className="campo-desplegable actividad-campo" data-open={open || undefined}>
        <input
          id={info.id} name={info.id} type="text" role="combobox" required={info.required} autoComplete="off" spellCheck={false}
          aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list"
          aria-activedescendant={open && current ? optionId(current) : undefined}
          aria-invalid={Boolean(info.error)} aria-describedby={describedBy(info)}
          placeholder={open && selectedLabel ? selectedLabel : 'Buscá por tarea, rubro o norma'}
          value={open ? query : selectedLabel}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(undefined)
            setOpen(true)
          }}
          onClick={show} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
          className={controlStyle + ' actividad-input'}
        />
        <ChevronDown aria-hidden="true" size={18} className="campo-desplegable-chevron" />
        {open && (
          // Sin sacarle el foco al campo: apretar dentro de la lista no la cierra.
          <div ref={list} id={listId} role="listbox" aria-label="Catálogo de actividades" className="actividad-lista"
            onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}>
            {groups.map(({ sector, activities: entries }, index) => (
              <div key={sector} role="group" aria-labelledby={`${listId}-rubro-${index}`}>
                <p id={`${listId}-rubro-${index}`} className="actividad-rubro">{sector}</p>
                {entries.map((activity) => {
                  const admitted = admitsSex(activity, sex)
                  const limit = sexLimit(activity)
                  return (
                    <div key={activity.codigo} {...option(activity.codigo, !admitted)}>
                      <span className="actividad-opcion-texto">
                        <span className="actividad-opcion-nombre">{activity.actividad}</span>
                        <span className="actividad-opcion-detalle">
                          {activity.norma} · {activityRequirements(activity, sex)}{limit && ` · ${limit}`}
                        </span>
                      </span>
                      {activity.codigo === choice && <Check aria-hidden="true" size={17} strokeWidth={2.25} className="shrink-0" />}
                    </div>
                  )
                })}
              </div>
            ))}
            {groups.length === 0 && (
              <p role="presentation" className="actividad-vacio">
                {activities.length === 0 ? 'Todavía no hay actividades del catálogo para mostrar.' : `Ninguna actividad del catálogo coincide con «${query}».`}
              </p>
            )}
            <div {...option(manualActivity)} className="actividad-opcion actividad-opcion-manual">
              <PencilLine aria-hidden="true" size={16} className="shrink-0" />
              <span className="actividad-opcion-texto"><span className="actividad-opcion-nombre">{manualLabel}</span></span>
              {choice === manualActivity && <Check aria-hidden="true" size={17} strokeWidth={2.25} className="shrink-0" />}
            </div>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {open && query.trim() ? (matches.length === 1 ? '1 actividad' : `${matches.length} actividades`) : ''}
      </p>
      <FieldMessages {...info} />
    </div>
  )
}
