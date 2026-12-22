import { useCaseField } from '../../lib/caso/caseStore'
import {
  estadosDeLaBase, mismaBase, pideMotivo,
  type BaseComparada, type ConciliacionResultado, type Decision,
} from './conciliacionDraft'

/**
 * Cómo queda la base después de compararla (B31): conciliada, pendiente o con una excepción escrita. Es del profesional
 * y se guarda con el caso. Si después cambia un dato, la decisión sigue a la vista pero deja de valer para lo nuevo.
 */
export function DecisionDeLaBase({ resultado, base, vigente }: {
  resultado: ConciliacionResultado
  /** La comparación que se está decidiendo. */
  base: BaseComparada
  vigente: boolean
}) {
  const [decision, setDecision] = useCaseField<Decision | undefined>('conciliacion.decision', undefined)
  const deEsta = mismaBase(decision?.base, base)
  const actual = deEsta && vigente ? decision : undefined
  const falta = actual && pideMotivo(actual.estado, resultado) && !actual.motivo.trim()

  return (
    <section aria-labelledby="conciliacion-decision" className={`surface grid gap-3 p-4 sm:p-6 ${decision ? '' : 'no-print'}`.trim()}>
      <div className="grid gap-1">
        <h2 id="conciliacion-decision" className="surface-heading m-0">Cómo queda esta base</h2>
        <p className="no-print m-0 text-sm text-slate-700">Lo decidís vos. Se guarda con el caso y vale para esta comparación.</p>
      </div>
      {decision && !actual && (
        <p className="callout-banner is-warning m-0" role="status">
          La decisión «{estadosDeLaBase[decision.estado].nombre}»{decision.motivo.trim() && ` (${decision.motivo.trim()})`} es de una comparación anterior.
          {vigente ? ' Elegí cómo queda esta.' : ' Volvé a comparar para decidir de nuevo.'}
        </p>
      )}
      {actual && (
        <p className="solo-impresion m-0 text-sm">
          <strong>{estadosDeLaBase[actual.estado].nombre}.</strong> {actual.motivo.trim()}
        </p>
      )}
      {vigente && (
        <fieldset className="no-print grid min-w-0 gap-2">
          <legend className="sr-only">Estado de la base</legend>
          {(Object.keys(estadosDeLaBase) as Decision['estado'][]).map((estado) => (
            <label key={estado} className="comparativo-opcion">
              <input type="radio" name="conciliacion-estado" className="size-4 accent-accent" checked={actual?.estado === estado}
                onChange={() => setDecision({ estado, motivo: decision && deEsta ? decision.motivo : '', base })} />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium text-slate-900">{estadosDeLaBase[estado].nombre}</span>
                <span className="text-xs text-slate-600">{estadosDeLaBase[estado].ayuda}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {actual && (
        <div className="no-print grid min-w-0 gap-1">
          <label htmlFor="conciliacion-motivo" className="text-sm font-semibold text-slate-900">
            {pideMotivo(actual.estado, resultado) ? 'Por qué se acepta la diferencia' : 'Una nota (opcional)'}
          </label>
          <textarea id="conciliacion-motivo" rows={3} maxLength={600} value={actual.motivo} aria-invalid={Boolean(falta)}
            aria-describedby={falta ? 'conciliacion-motivo-falta' : undefined}
            className="wizard-control w-full min-w-0 rounded-lg border px-3 py-2 text-base text-slate-950"
            onChange={(event) => setDecision({ ...actual, motivo: event.target.value })} />
          {falta && (
            <p id="conciliacion-motivo-falta" className="m-0 text-sm font-medium text-rose-900">
              {actual.estado === 'conciliada'
                ? 'Todavía hay datos que difieren. Escribí por qué se da por conciliada.'
                : 'Escribí el motivo: quien retome el caso lo va a necesitar.'}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
