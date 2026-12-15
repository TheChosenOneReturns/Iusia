import { formatIsoDate } from '../../lib/format'
import type { ServiceInput } from './caseDraft'
import { CaseInput, FoldedField } from './CaseFields'

type Declaration = NonNullable<ServiceInput['declaracion_insalubridad']>
export interface DeclarationRow {
  /** El lugar del servicio en la carga, desde 0. */
  index: number
  id: number
  service: ServiceInput
}

const empty: Declaration = { fecha: '', norma: '' }
const isLoaded = ({ service: { declaracion_insalubridad: declaration } }: DeclarationRow) =>
  Boolean(declaration?.fecha || declaration?.norma)

/**
 * La declaración de insalubridad de cada servicio del régimen (contrato T-121). Es opcional: si el lugar se declaró
 * insalubre después de empezar el servicio, la API computa igual los meses anteriores y lo avisa en el resultado.
 */
export function InsalubrityDeclarationFields({ rows, errors, folded, onChange }: {
  rows: readonly DeclarationRow[]
  errors: Record<string, string>
  /** Con «Otra actividad» no se sabe si es una tarea insalubre: va plegada. */
  folded: boolean
  onChange: (index: number, declaration: Declaration) => void
}) {
  const errorOf = (index: number, field: keyof Declaration) => errors[`servicios.${index}.declaracion_insalubridad.${field}`]
  const fields = (
    <>
      <p className="m-0 text-sm text-slate-700">
        Opcional. Si la autoridad laboral declaró insalubre el lugar cuando el servicio ya había empezado, cargá la fecha y
        el acto. Los meses anteriores se computan igual, y el resultado avisa que en sede administrativa pueden computarse solo
        desde la declaración.
      </p>
      {rows.map(({ index, id, service }) => {
        const declaration = service.declaracion_insalubridad ?? empty
        const change = (field: Partial<Declaration>) => onChange(index, { ...declaration, ...field })
        const noEffect = declaration.fecha !== '' && service.desde !== '' && service.desde >= declaration.fecha
        return (
          <fieldset key={id} className="min-w-0">
            <legend className="mb-2 text-sm font-medium text-slate-700">
              Declaración del servicio {index + 1}
              {service.desde && service.hasta && ` · ${formatIsoDate(service.desde)} al ${formatIsoDate(service.hasta)}`}
            </legend>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <CaseInput id={'insalubridad-fecha-' + id} label="Fecha de la declaración" type="date"
                hint={noEffect ? 'El servicio empezó después de la declaración: el dato no cambia el cálculo.' : undefined}
                value={declaration.fecha} error={errorOf(index, 'fecha')} onChange={(fecha) => change({ fecha })} />
              <CaseInput id={'insalubridad-norma-' + id} label="Acto que la declaró"
                hint="Por ejemplo, la resolución de la autoridad laboral de la provincia, con su número."
                value={declaration.norma} error={errorOf(index, 'norma')} onChange={(norma) => change({ norma })} />
            </div>
          </fieldset>
        )
      })}
    </>
  )

  if (!folded) {
    return (
      <fieldset className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
        <legend className="px-1 text-sm font-bold text-slate-700">Declaración de insalubridad</legend>
        {fields}
      </fieldset>
    )
  }
  const loaded = rows.filter(isLoaded).length
  return (
    <FoldedField title="Declaración de insalubridad" open={loaded > 0 || rows.some(({ index }) => errorOf(index, 'fecha') || errorOf(index, 'norma'))}
      value={loaded === 0 ? 'Sin datos' : loaded === 1 ? 'Cargada en 1 servicio' : `Cargada en ${loaded} servicios`}>
      {fields}
    </FoldedField>
  )
}
