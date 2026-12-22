import { ArrowDown, ArrowUp, ChevronDown, Copy, Info, Layers, Plus, RotateCcw, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { StatusPill } from '../../components/ui/StatusPill'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { criteria } from '../caso/caseLabels'
import type { SpecialRegime } from '../caso/specialRegime'
import { CourtIntervals } from '../movilidad/CourtIntervals'
import type { VentanaTemporal } from '../movilidad/tramosTimeline'
import {
  MAX_ESCENARIOS,
  MAX_NOMBRE_ESCENARIO,
  agregarEscenario,
  duplicarEscenario,
  fijarComoBase,
  moverEscenario,
  quitarEscenario,
  siguienteIdEscenario,
  type EscenarioBorrador,
  type EstadoBaseEstimada,
  type FuenteCobrado,
  type ModoEscenarios,
  type MotivoSinPropuesta,
} from './comparativoDraft'

type Props = {
  modo: ModoEscenarios
  escenarios: EscenarioBorrador[]
  cobrado: FuenteCobrado
  estadoBase: EstadoBaseEstimada
  regimen?: SpecialRegime
  tieneSerieCargo: boolean
  propuestaAutomaticaVigente: boolean
  motivoSinPropuesta?: MotivoSinPropuesta
  siguienteId: number
  baseReferenciaId?: number
  descarteAutomaticoDisponible?: number
  ventanaTramos?: VentanaTemporal
  disabled: boolean
  errores: Record<string, string>
  onPersonalizarDesdePropuesta: () => void
  onPersonalizarNuevo: () => void
  onVolverAutomatico: () => void
  onRecuperarDescarteAutomatico?: () => void
  onChange: (escenarios: EscenarioBorrador[], siguienteId?: number) => void
}

type UltimoQuitado = {
  escenario: EscenarioBorrador
  indice: number
}

function erroresDeTramos(errores: Record<string, string>, indice: number): Record<string, string> {
  const prefijo = `escenarios.${indice}.`
  const remapeados: Record<string, string> = {}
  for (const [clave, mensaje] of Object.entries(errores)) {
    if (clave.startsWith(`${prefijo}tramos_sentencia.`)) {
      remapeados[clave.slice(prefijo.length)] = mensaje
    }
  }
  return remapeados
}

function tieneErrorDeTramo(errores: Record<string, string>, indice: number): boolean {
  const prefijo = `escenarios.${indice}.tramos_sentencia`
  return Object.keys(errores).some((clave) => clave === prefijo || clave.startsWith(`${prefijo}.`))
}

/** Editor de escenarios personalizados para `POST /v1/comparativo` (E3-01): de 1 a 8 alternativas con nombres únicos. */
export function EscenariosEditor({
  modo,
  escenarios,
  cobrado,
  estadoBase,
  regimen,
  tieneSerieCargo,
  propuestaAutomaticaVigente,
  motivoSinPropuesta,
  siguienteId,
  baseReferenciaId,
  descarteAutomaticoDisponible = 0,
  ventanaTramos,
  disabled,
  errores,
  onPersonalizarDesdePropuesta,
  onPersonalizarNuevo,
  onVolverAutomatico,
  onRecuperarDescarteAutomatico,
  onChange,
}: Props) {
  const [tramosAbiertos, setTramosAbiertos] = useState<Record<number, boolean>>({})
  const [confirmarQuitarId, setConfirmarQuitarId] = useState<number | null>(null)
  const [confirmarAutomatico, setConfirmarAutomatico] = useState(false)
  const [ultimoQuitado, setUltimoQuitado] = useState<UltimoQuitado | null>(null)

  if (modo === 'automatico') {
    return (
      <section id="comparativo-editor-escenarios" aria-labelledby="comparativo-editor-titulo" className="comparativo-escenarios-resumen">
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers aria-hidden="true" size={16} className="shrink-0 text-slate-700" />
            <h3 id="comparativo-editor-titulo" className="m-0 text-sm font-semibold text-slate-900">Escenarios a comparar</h3>
            <StatusPill tone="official">Propuesta automática</StatusPill>
          </div>
          <p className="m-0 text-xs text-slate-600">
            Sin escenarios personalizados, la API propone los que aplican al caso (hasta {MAX_ESCENARIOS}).
          </p>
          {!propuestaAutomaticaVigente && motivoSinPropuesta === 'personalizada' && (
            <p className="m-0 text-xs text-slate-700" role="note">
              El resultado visible proviene de escenarios personalizados. Volvé a comparar para obtener la propuesta automática vigente antes de editarla, o personalizá desde cero.
            </p>
          )}
          {!propuestaAutomaticaVigente && motivoSinPropuesta === 'desactualizada' && (
            <p className="m-0 text-xs text-slate-700" role="note">
              Cambiaron datos del cálculo respecto de la propuesta anterior. Volvé a comparar para actualizar la propuesta automática antes de editarla, o personalizá desde cero.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {propuestaAutomaticaVigente ? (
            <button type="button" className={secondaryButton} disabled={disabled} onClick={onPersonalizarDesdePropuesta}>
              Editar a partir de esta propuesta
            </button>
          ) : (
            <button type="button" className={secondaryButton} disabled={disabled} onClick={onPersonalizarNuevo}>
              Personalizar escenarios
            </button>
          )}
        </div>
        {descarteAutomaticoDisponible > 0 && onRecuperarDescarteAutomatico && (
          <div role="status" className="comparativo-recuperacion w-full">
            <span>
              Volviste a la propuesta automática y se descartaron {descarteAutomaticoDisponible}{' '}
              {descarteAutomaticoDisponible === 1 ? 'escenario personalizado' : 'escenarios personalizados'}.
            </span>
            <button
              type="button"
              className="comparativo-escenario-btn"
              disabled={disabled}
              onClick={onRecuperarDescarteAutomatico}
            >
              Recuperar escenarios descartados
            </button>
          </div>
        )}
      </section>
    )
  }

  const superaMaximo = escenarios.length > MAX_ESCENARIOS
  const enMaximo = escenarios.length >= MAX_ESCENARIOS
  const quitarActivo = confirmarQuitarId !== null && escenarios.some((item) => item.id === confirmarQuitarId)
    ? confirmarQuitarId
    : null
  const puedeDeshacer = Boolean(
    ultimoQuitado
    && !enMaximo
    && !escenarios.some((item) => item.id === ultimoQuitado.escenario.id),
  )

  function actualizar(id: number, cambio: Partial<EscenarioBorrador>) {
    onChange(escenarios.map((item) => (item.id === id ? { ...item, ...cambio } : item)))
  }

  function duplicar(id: number) {
    const idNuevo = siguienteIdEscenario(escenarios, siguienteId, baseReferenciaId)
    setConfirmarQuitarId(null)
    setConfirmarAutomatico(false)
    onChange(duplicarEscenario(escenarios, id, idNuevo), idNuevo)
  }

  function agregar() {
    const idNuevo = siguienteIdEscenario(escenarios, siguienteId, baseReferenciaId)
    setConfirmarQuitarId(null)
    setConfirmarAutomatico(false)
    onChange(agregarEscenario(escenarios, idNuevo), idNuevo)
  }

  function confirmarEliminacion(escenario: EscenarioBorrador, indice: number) {
    setUltimoQuitado({ escenario, indice })
    setConfirmarQuitarId(null)
    setConfirmarAutomatico(false)
    onChange(quitarEscenario(escenarios, escenario.id))
  }

  function deshacerEliminacion() {
    if (!ultimoQuitado || enMaximo) return
    if (escenarios.some((item) => item.id === ultimoQuitado.escenario.id)) {
      setUltimoQuitado(null)
      return
    }
    const posicion = Math.min(Math.max(0, ultimoQuitado.indice), escenarios.length)
    const restaurada = [
      ...escenarios.slice(0, posicion),
      ultimoQuitado.escenario,
      ...escenarios.slice(posicion),
    ]
    setUltimoQuitado(null)
    onChange(restaurada)
  }

  function confirmarVueltaAutomatico() {
    setConfirmarAutomatico(false)
    setConfirmarQuitarId(null)
    setUltimoQuitado(null)
    onVolverAutomatico()
  }

  return (
    <section id="comparativo-editor-escenarios" aria-labelledby="comparativo-editor-titulo" className="comparativo-escenarios-editor">
      <div className="comparativo-escenarios-cabecera">
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers aria-hidden="true" size={16} className="shrink-0 text-slate-700" />
            <h3 id="comparativo-editor-titulo" className="m-0 text-sm font-semibold text-slate-900">Escenarios a comparar</h3>
            <StatusPill tone={superaMaximo ? 'danger' : 'judicial'}>
              {escenarios.length} de {MAX_ESCENARIOS} escenarios
            </StatusPill>
          </div>
          <p className="m-0 text-xs text-slate-600">
            Partí de la propuesta, duplicá o editá alternativas con nombres distintos. El orden define cómo se comparan.
          </p>
        </div>
        <button
          type="button"
          className={secondaryButton + ' inline-flex items-center gap-1.5'}
          disabled={disabled}
          aria-expanded={confirmarAutomatico}
          onClick={() => {
            setConfirmarQuitarId(null)
            setConfirmarAutomatico((prev) => !prev)
          }}
        >
          <RotateCcw aria-hidden="true" size={15} /> Volver a la propuesta automática
        </button>
      </div>

      {confirmarAutomatico && (
        <div
          role="region"
          aria-label="Confirmar vuelta a la propuesta automática"
          className="comparativo-confirmacion"
        >
          <p className="m-0 text-sm text-slate-900">
            ¿Volver a la propuesta automática? Se descartarán los {escenarios.length}{' '}
            {escenarios.length === 1 ? 'escenario personalizado actual' : 'escenarios personalizados actuales'}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="comparativo-escenario-btn is-danger"
              disabled={disabled}
              onClick={confirmarVueltaAutomatico}
            >
              Confirmar vuelta a automático
            </button>
            <button
              type="button"
              className="comparativo-escenario-btn"
              disabled={disabled}
              onClick={() => setConfirmarAutomatico(false)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {ultimoQuitado && (
        <div role="status" className="comparativo-recuperacion">
          <span>Se quitó «{ultimoQuitado.escenario.nombre.trim() || 'Escenario'}».</span>
          <button
            type="button"
            className="comparativo-escenario-btn"
            disabled={disabled || !puedeDeshacer}
            onClick={deshacerEliminacion}
          >
            Deshacer eliminación
          </button>
        </div>
      )}

      {errores.escenarios && (
        <p id="comparativo-escenarios-error" role="alert" className="callout-banner is-danger m-0 text-sm">
          {errores.escenarios}
        </p>
      )}

      {estadoBase.cambioDeBase && estadoBase.aviso && (
        <p role="status" className="callout-banner is-warning m-0 text-sm">
          {estadoBase.aviso}
        </p>
      )}

      {!estadoBase.cambioDeBase && estadoBase.nota && (
        <p role="note" className="comparativo-escenarios-nota m-0">
          <Info aria-hidden="true" size={15} className="mt-0.5 shrink-0" />
          <span>{estadoBase.nota}</span>
        </p>
      )}

      <ol className="comparativo-escenarios-lista" aria-label="Lista de escenarios personalizados">
        {escenarios.map((escenario, index) => {
          const esPrimero = index === 0
          const nombreVisible = escenario.nombre.trim() || `Escenario ${index + 1}`
          const siguienteNombre = escenarios[1]?.nombre.trim() || 'Escenario 2'
          const enConfirmacion = quitarActivo === escenario.id
          const errorTramos = errores[`escenarios.${index}.tramos_sentencia`]
          const errorTope = errores[`escenarios.${index}.tope_haber_maximo`]
          const errorEspecial = errores[`escenarios.${index}.movilidad_regimen_especial`]
          const tramosConError = tieneErrorDeTramo(errores, index)
          const desplegado = tramosConError || Boolean(tramosAbiertos[escenario.id])
          const cantidadTramos = escenario.tramos_sentencia.length

          return (
            <li
              key={escenario.id}
              className="comparativo-escenario-card"
              data-base={esPrimero && cobrado === 'estimado' ? 'true' : undefined}
              data-primero={esPrimero ? 'true' : undefined}
            >
              <div className="comparativo-escenario-cabecera">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="comparativo-escenario-orden" aria-hidden="true">{index + 1}.º</span>
                  <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{nombreVisible}</span>
                  {esPrimero && cobrado === 'estimado' && (
                    <StatusPill tone={estadoBase.cambioDeBase ? 'warning' : 'official'}>Base estimada</StatusPill>
                  )}
                  {esPrimero && cobrado === 'liquidacion' && (
                    <StatusPill tone="prescribed">1.º en orden</StatusPill>
                  )}
                </div>

                <div className="comparativo-escenario-acciones" role="group" aria-label={`Acciones de ${nombreVisible}`}>
                  {!esPrimero && (
                    <button
                      type="button"
                      className="comparativo-escenario-btn"
                      disabled={disabled}
                      onClick={() => {
                        setConfirmarQuitarId(null)
                        onChange(fijarComoBase(escenarios, escenario.id))
                      }}
                    >
                      <Star aria-hidden="true" size={14} />
                      {cobrado === 'estimado' ? 'Usar como base' : 'Mover primero'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="comparativo-escenario-btn"
                    disabled={disabled || index === 0}
                    aria-label={`Subir escenario ${index + 1}`}
                    title="Subir"
                    onClick={() => {
                      setConfirmarQuitarId(null)
                      onChange(moverEscenario(escenarios, index, index - 1))
                    }}
                  >
                    <ArrowUp aria-hidden="true" size={14} />
                  </button>
                  <button
                    type="button"
                    className="comparativo-escenario-btn"
                    disabled={disabled || index === escenarios.length - 1}
                    aria-label={`Bajar escenario ${index + 1}`}
                    title="Bajar"
                    onClick={() => {
                      setConfirmarQuitarId(null)
                      onChange(moverEscenario(escenarios, index, index + 1))
                    }}
                  >
                    <ArrowDown aria-hidden="true" size={14} />
                  </button>
                  <button
                    type="button"
                    className="comparativo-escenario-btn"
                    disabled={disabled || enMaximo}
                    aria-label={`Duplicar escenario ${nombreVisible}`}
                    onClick={() => duplicar(escenario.id)}
                  >
                    <Copy aria-hidden="true" size={14} /> Duplicar
                  </button>
                  <button
                    type="button"
                    className="comparativo-escenario-btn is-danger"
                    disabled={disabled || escenarios.length <= 1}
                    aria-label={`Quitar escenario ${nombreVisible}`}
                    aria-expanded={enConfirmacion}
                    onClick={() => {
                      setConfirmarAutomatico(false)
                      setConfirmarQuitarId((prev) => (prev === escenario.id ? null : escenario.id))
                    }}
                  >
                    <Trash2 aria-hidden="true" size={14} /> Quitar
                  </button>
                </div>
              </div>

              {enConfirmacion && (
                <div
                  role="region"
                  aria-label={`Confirmar eliminación de ${nombreVisible}`}
                  className="comparativo-confirmacion"
                >
                  <p className="m-0 text-sm text-slate-900">
                    {esPrimero && cobrado === 'estimado'
                      ? `¿Quitar el escenario base «${nombreVisible}»? «${siguienteNombre}» pasará a ser el 1.º escenario y la nueva base del cobrado estimado.`
                      : esPrimero
                        ? `¿Quitar el escenario «${nombreVisible}»? «${siguienteNombre}» pasará al 1.º lugar del orden.`
                        : `¿Quitar el escenario «${nombreVisible}»?`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="comparativo-escenario-btn is-danger"
                      disabled={disabled}
                      onClick={() => confirmarEliminacion(escenario, index)}
                    >
                      Confirmar eliminación
                    </button>
                    <button
                      type="button"
                      className="comparativo-escenario-btn"
                      disabled={disabled}
                      onClick={() => setConfirmarQuitarId(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <CaseInput
                  id={`comparativo-escenario-${escenario.id}-nombre`}
                  label="Nombre"
                  required
                  value={escenario.nombre}
                  hint={`Único en la comparación (hasta ${MAX_NOMBRE_ESCENARIO} caracteres).`}
                  error={errores[`escenarios.${index}.nombre`]}
                  onChange={(nombre) => actualizar(escenario.id, { nombre })}
                />
                <CaseSelect
                  id={`comparativo-escenario-${escenario.id}-criterio`}
                  label="Criterio de actualización"
                  options={criteria}
                  value={escenario.criterio_actualizacion}
                  error={errores[`escenarios.${index}.criterio_actualizacion`]}
                  onChange={(criterio_actualizacion) => actualizar(escenario.id, { criterio_actualizacion })}
                />
              </div>

              <div className="grid min-w-0 gap-2">
                <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
                  <input
                    id={`comparativo-escenario-${escenario.id}-tope`}
                    type="checkbox"
                    className="mt-0.5 size-4 accent-accent"
                    disabled={disabled || Boolean(escenario.movilidad_regimen_especial)}
                    checked={escenario.tope_haber_maximo}
                    onChange={(event) => actualizar(escenario.id, { tope_haber_maximo: event.target.checked })}
                  />
                  <span className="grid gap-0.5">
                    <span className="font-medium text-slate-900">Aplicar tope del haber máximo</span>
                    <span className="text-xs text-slate-600">
                      {escenario.movilidad_regimen_especial
                        ? 'La movilidad propia del régimen especial no lleva tope del haber máximo.'
                        : 'Desmarcalo si la sentencia declaró inconstitucional el tope (Ley 24.463 art. 9 inc. 3).'}
                    </span>
                  </span>
                </label>
                {errorTope && <p role="alert" className="m-0 text-sm font-medium text-rose-900">{errorTope}</p>}

                {(regimen || escenario.movilidad_regimen_especial) && (
                  <>
                    <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
                      <input
                        id={`comparativo-escenario-${escenario.id}-regimen`}
                        type="checkbox"
                        className="mt-0.5 size-4 accent-accent"
                        disabled={disabled}
                        checked={Boolean(escenario.movilidad_regimen_especial)}
                        onChange={(event) => {
                          const activo = event.target.checked
                          actualizar(escenario.id, {
                            movilidad_regimen_especial: activo || undefined,
                            ...(activo ? { tope_haber_maximo: true, tramos_sentencia: [] } : {}),
                          })
                        }}
                      />
                      <span className="grid gap-0.5">
                        <span className="font-medium text-slate-900">Movilidad del régimen especial</span>
                        <span className="text-xs text-slate-600">
                          {tieneSerieCargo
                            ? 'El haber sigue la remuneración del cargo en actividad cargada arriba (sin tramos de sentencia ni quita de tope).'
                            : 'Requiere cargar la serie de remuneración del cargo en actividad arriba.'}
                        </span>
                      </span>
                    </label>
                    {errorEspecial && <p role="alert" className="m-0 text-sm font-medium text-rose-900">{errorEspecial}</p>}
                  </>
                )}
              </div>

              {escenario.movilidad_regimen_especial ? (
                errorTramos ? <p role="alert" className="m-0 text-sm font-medium text-rose-900">{errorTramos}</p> : null
              ) : (
                <details
                  className="comparativo-tramos-details"
                  open={desplegado}
                  onToggle={(event) => {
                    const abierto = event.currentTarget.open
                    setTramosAbiertos((prev) => (prev[escenario.id] === abierto ? prev : { ...prev, [escenario.id]: abierto }))
                  }}
                >
                  <summary className="comparativo-tramos-resumen">
                    <span>
                      {cantidadTramos > 0
                        ? `Tramos de sentencia (${cantidadTramos})`
                        : 'Tramos de sentencia (sin tramos: movilidad legal)'}
                    </span>
                    <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
                  </summary>
                  <div className="grid gap-2 pt-2">
                    {errorTramos && <p role="alert" className="m-0 text-sm font-medium text-rose-900">{errorTramos}</p>}
                    <CourtIntervals
                      intervals={escenario.tramos_sentencia}
                      errors={erroresDeTramos(errores, index)}
                      disabled={disabled}
                      description="Si no cargás tramos, el escenario aplica la movilidad legal de cada período."
                      ventana={ventanaTramos}
                      onChange={(tramos_sentencia) => actualizar(escenario.id, { tramos_sentencia })}
                    />
                  </div>
                </details>
              )}
            </li>
          )
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={secondaryButton + ' inline-flex items-center gap-2'}
          disabled={disabled || enMaximo}
          onClick={agregar}
        >
          <Plus aria-hidden="true" size={16} /> Agregar escenario
        </button>
        {enMaximo && (
          <p className="m-0 text-xs font-medium text-slate-700" role="status">
            Alcanzaste el máximo de {MAX_ESCENARIOS} escenarios por comparación.
          </p>
        )}
      </div>
    </section>
  )
}
