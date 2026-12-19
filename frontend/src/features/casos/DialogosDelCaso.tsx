import { FileWarning, GitCompareArrows } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { StatusPill, type StatusTone } from '../../components/ui/StatusPill'
import { useCaseStore } from '../../lib/caso/caseStore'
import {
  guardarCaso, posponerConflicto, resolverConflicto, useConflictoEnRevision, useEstadoAutoguardado, type Conflicto,
} from '../../lib/casos/autoguardado'
import { usePreguntaDeSalida, type PreguntaDeSalida } from '../../lib/casos/salida'
import { useSession } from '../../lib/casos/session'
import { CasosError, puedeGuardar } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { useDialogExit } from '../../lib/useDialogExit'
import { compararCaso, type Lado } from './cambiosDelCaso'
import { tramiteFor } from './caseActions'

function Dialogo({ id, ancho, onClose, children }: { id: string; ancho?: boolean; onClose: () => void; children: (cerrar: () => void) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { closing, requestClose } = useDialogExit(dialog, onClose)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])
  return (
    <dialog ref={dialog} className={`reauth-dialog ${ancho ? 'is-ancho' : ''}`} aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-detalle`}
      data-closing={closing || undefined} onCancel={(event) => { event.preventDefault(); requestClose() }}>
      {children(requestClose)}
    </dialog>
  )
}

const lados: Record<Lado, { texto: string; tono: StatusTone }> = {
  alla: { texto: 'Cambió en la otra sesión', tono: 'warning' },
  aca: { texto: 'Cambiaste acá', tono: 'ink' },
  ambas: { texto: 'Cambió en las dos', tono: 'warning' },
}

const Cambio = () => <span className="cambios-marca">cambió</span>

const momento = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' })

/** Los cambios de cada lado antes de reemplazar una versión: nada se decide solo (E1-06, DESIGN.md §11.4). */
function RevisarCambios({ conflicto }: { conflicto: Conflicto }) {
  const store = useCaseStore()
  const session = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { vigente, base } = conflicto
  const secciones = useMemo(() => (store ? compararCaso(base, store.snapshot(), vigente.snapshot) : []), [store, base, vigente])
  const aparte = `${vigente.nombre} (mi versión)`

  async function decidir(eleccion: 'guardado' | 'aparte' | 'mio') {
    if (!store || busy) return
    setBusy(true)
    setError('')
    try {
      const caso = await resolverConflicto(session, store, eleccion, eleccion === 'aparte' ? aparte : undefined)
      if (caso) {
        showToast(eleccion === 'guardado' ? `Abriste la versión guardada de «${caso.nombre}».` : `Caso guardado: ${caso.nombre}`)
      }
    } catch (problem) {
      setError(problem instanceof CasosError && problem.codigo === 'CONFLICTO'
        ? 'El caso volvió a cambiar mientras decidías. Los cambios de abajo ya son los nuevos: revisalos otra vez.'
        : problem instanceof Error ? problem.message : 'No pudimos guardar el caso.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialogo id="revisar-cambios" ancho onClose={posponerConflicto}>
      {(cerrar) => (
        <div className="grid gap-4">
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><GitCompareArrows aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="revisar-cambios-titulo" className="surface-heading m-0">«{vigente.nombre}» cambió en otra sesión</h2>
          </div>
          <p id="revisar-cambios-detalle" className="m-0 text-sm text-slate-700">
            Hay una versión guardada el <time dateTime={vigente.modificado}>{momento.format(new Date(vigente.modificado))}</time>, distinta de la que tenés en
            pantalla. Nada se reemplaza hasta que elijas.
          </p>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="cambios-lista" role="region" aria-label="Cambios de cada versión" tabIndex={0}>
            {secciones.length === 0 && <p className="m-0 text-sm text-slate-700">Los datos que se ven son iguales: cambió el orden o un dato interno.</p>}
            {secciones.map(({ titulo, lado, filas, mas }) => (
              <section key={titulo} className="cambios-seccion" aria-label={titulo}>
                <h3 className="cambios-titulo">{titulo} <StatusPill tone={lados[lado].tono}>{lados[lado].texto}</StatusPill></h3>
                <table className="cambios-tabla">
                  <thead><tr><th scope="col">Dato</th><th scope="col">En tu pantalla</th><th scope="col">Guardado</th></tr></thead>
                  <tbody>
                    {filas.map((fila, i) => (
                      <tr key={i}>
                        <th scope="row">{fila.nombre}</th>
                        <td data-rotulo="En tu pantalla" className="tabular-amount">{fila.aca}{fila.lado !== 'alla' && <Cambio />}</td>
                        <td data-rotulo="Guardado" className="tabular-amount">{fila.guardado}{fila.lado !== 'aca' && <Cambio />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {mas > 0 && <p className="m-0 text-xs text-slate-600">Y {mas} {mas === 1 ? 'dato más' : 'datos más'}.</p>}
              </section>
            ))}
          </div>
          <ul role="list" className="cambios-opciones">
            <li>
              <button type="button" className="inicio-primario" aria-disabled={busy} onClick={() => void decidir('aparte')}>Guardar lo mío aparte</button>
              <span>Quedan los dos: lo tuyo como «{aparte}».</span>
            </li>
            <li>
              <button type="button" className="inicio-secundario" aria-disabled={busy} onClick={() => void decidir('mio')}>Reemplazar con lo mío</button>
              <span>La versión guardada se pierde, salvo los cálculos con constancia.</span>
            </li>
            <li>
              <button type="button" className="inicio-secundario" aria-disabled={busy} onClick={() => void decidir('guardado')}>Usar la guardada</button>
              <span>Se descarta lo que cambiaste en tu pantalla.</span>
            </li>
          </ul>
          <button type="button" className="text-link justify-self-end text-sm font-semibold underline" onClick={cerrar}>Decidir después</button>
        </div>
      )}
    </Dialogo>
  )
}

/** Antes de dejar un caso con algo sin guardar (E1-06). */
function SalirDelCaso({ pregunta }: { pregunta: PreguntaDeSalida }) {
  const store = useCaseStore()
  const session = useSession()
  const { pathname } = useLocation()
  const autoguardado = useEstadoAutoguardado()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const nombre = session.casoAbierto?.nombre
  const conflicto = autoguardado.estado === 'pausado' && autoguardado.causa === 'conflicto'
  const puede = puedeGuardar(session.sesion)

  async function guardar() {
    if (!store || busy) return
    setBusy(true)
    setError('')
    try {
      const caso = await guardarCaso(session, store, { tramite: tramiteFor(pathname) })
      showToast(`Caso guardado: ${caso.nombre}`)
      pregunta.responder(true)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos guardar el caso.')
      setBusy(false)
    }
  }

  return (
    <Dialogo id="salir-del-caso" onClose={() => pregunta.responder(false)}>
      {(cerrar) => (
        <div className="grid gap-4">
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><FileWarning aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="salir-del-caso-titulo" className="surface-heading m-0">Hay cambios sin guardar</h2>
          </div>
          <div id="salir-del-caso-detalle" className="grid gap-2 text-sm text-slate-700">
            {pregunta.resultados && (
              <p className="m-0">{nombre ? <>El resultado que calculaste todavía no está en «{nombre}».</> : 'El resultado que calculaste todavía no está en ningún caso.'}</p>
            )}
            {pregunta.borrador && (
              <p className="m-0">Lo último que cargaste no se pudo guardar.{'mensaje' in autoguardado ? ` ${autoguardado.mensaje}` : ''}</p>
            )}
            <p className="m-0">Si seguís sin guardar, se pierde.</p>
          </div>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Volver al caso</button>
            <button type="button" className="inicio-secundario" onClick={() => pregunta.responder(true)}>Seguir sin guardar</button>
            {puede && !conflicto && (
              <button type="button" className="inicio-primario" aria-disabled={busy} onClick={() => void guardar()}>{busy ? 'Guardando…' : 'Guardar y seguir'}</button>
            )}
          </div>
        </div>
      )}
    </Dialogo>
  )
}

/** Los diálogos que cuidan el caso abierto, en su propio chunk: casi nunca hacen falta. */
export function DialogosDelCaso() {
  const conflicto = useConflictoEnRevision()
  const pregunta = usePreguntaDeSalida()
  return (
    <>
      {pregunta && <SalirDelCaso pregunta={pregunta} />}
      {conflicto && <RevisarCambios conflicto={conflicto} />}
    </>
  )
}
