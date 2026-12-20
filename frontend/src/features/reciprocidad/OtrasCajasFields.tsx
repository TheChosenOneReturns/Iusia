import { CaseInput, CaseSelect, FoldedField } from '../caso/CaseFields'
import { resumenDeOtrasCajas, type OtraCajaDraft, type OtrasCajasDraft } from './otrasCajasDraft'

const tipos = { provincial: 'Provincial o municipal', profesional: 'De una profesión' } as const

/**
 * Los meses con aportes en ANSES y en cada otra caja, para el retiro y la pensión (T-177). Los errores llegan con la ruta
 * de la API: `meses_anses`, `otras_cajas.0.meses` (con `prefijo`, la del causante).
 */
export function OtrasCajasFields({ value, onChange, errors, prefijo = '' }: {
  value: OtrasCajasDraft
  onChange: (value: OtrasCajasDraft) => void
  errors: Record<string, string>
  prefijo?: string
}) {
  const cambiar = (id: number, cambio: Partial<OtraCajaDraft>) =>
    onChange({ ...value, cajas: value.cajas.map((fila) => fila.id === id ? { ...fila, ...cambio } : fila) })
  const conError = Object.keys(errors).some((campo) => campo.startsWith(prefijo + 'meses_anses') || campo.startsWith(prefijo + 'otras_cajas'))
  return (
    <FoldedField title="Aportes en otra caja (opcional)" value={resumenDeOtrasCajas(value)} open={value.cajas.length > 0 || conError}>
      <p className="m-0 text-sm text-slate-700">
        Si también aportó a una caja provincial, municipal o de una profesión. Cada mes va en una sola caja. Si la provincia le
        transfirió su caja a la Nación, esos meses son de ANSES.
      </p>
      {value.cajas.length > 0 && (
        <CaseInput id={prefijo + 'meses_anses'} label="Meses con aportes en ANSES" inputMode="numeric" required value={value.meses_anses}
          error={errors[prefijo + 'meses_anses']} onChange={(meses_anses) => onChange({ ...value, meses_anses })} />
      )}
      {value.cajas.map((fila, indice) => {
        const ruta = `${prefijo}otras_cajas.${indice}.`
        return (
          <fieldset key={fila.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
            <legend className="px-1 text-sm font-bold text-slate-700">Otra caja {indice + 1}</legend>
            <CaseSelect<OtraCajaDraft['caja']> id={`${ruta}caja`} label="Caja" options={tipos} value={fila.caja}
              error={errors[ruta + 'caja']} onChange={(caja) => cambiar(fila.id, { caja })} />
            <CaseInput id={`${ruta}nombre`} label="Nombre (opcional)" value={fila.nombre} error={errors[ruta + 'nombre']}
              onChange={(nombre) => cambiar(fila.id, { nombre })} />
            <CaseInput id={`${ruta}meses`} label="Meses con aportes" inputMode="numeric" required value={fila.meses}
              error={errors[ruta + 'meses']} onChange={(meses) => cambiar(fila.id, { meses })} />
            <button type="button" className="text-link justify-self-start text-sm font-semibold sm:col-span-3"
              onClick={() => onChange({ ...value, cajas: value.cajas.filter(({ id }) => id !== fila.id) })}>
              Quitar la otra caja {indice + 1}
            </button>
          </fieldset>
        )
      })}
      {value.cajas.length < 5 && (
        <button type="button" className="inline-flex min-h-11 items-center justify-self-start rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          onClick={() => onChange({
            ...value, cajas: [...value.cajas, { id: Math.max(0, ...value.cajas.map(({ id }) => id)) + 1, caja: 'provincial', nombre: '', meses: '' }],
          })}>
          Agregar otra caja
        </button>
      )}
    </FoldedField>
  )
}
