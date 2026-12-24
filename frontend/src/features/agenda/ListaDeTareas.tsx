import { Pencil, Trash2, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Dialogo } from '../../components/ui/Dialogo'
import { StatusPill } from '../../components/ui/StatusPill'
import { useSession } from '../../lib/casos/session'
import { CasosError, puedeGuardar, type Tarea } from '../../lib/casos/types'
import { gestosPermitidos } from '../../lib/movimiento'
import { showToast } from '../../lib/toast'
import { whenModified } from '../casos/piezas'
import { RowMenu } from '../casos/RowMenu'
import { TareaDialogo } from './TareaDialogo'
import { cuandoVence, fechaConDia, origenes } from './textos'
import type { Fila } from './useTareas'

interface Acciones {
  hoy: string
  /** En la portada, el caso ya se sabe: la fila no lo repite. */
  enCaso?: boolean
  onCambio: (tarea: Tarea) => void
  onBorrada: (id: string) => void
  onRecargar: () => void
}

function BorrarTarea({ tarea, onBorrar, onClose }: { tarea: Tarea; onBorrar: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function borrar(cerrar: () => void) {
    if (busy) return
    setBusy(true)
    try {
      await onBorrar()
      cerrar()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos borrar la tarea.')
      setBusy(false)
    }
  }
  return (
    <Dialogo id="borrar-tarea" onClose={onClose}>
      {(cerrar) => (
        <div className="grid gap-4">
          <h2 id="borrar-tarea-titulo" className="surface-heading m-0">¿Borrar esta tarea?</h2>
          <p id="borrar-tarea-detalle" className="m-0 text-sm text-slate-700">«{tarea.titulo}» se borra para todo el estudio y no se puede recuperar. Si ya está hecha, marcala: así queda en el expediente.</p>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="button" className="inicio-primario" aria-disabled={busy} onClick={() => void borrar(cerrar)}>{busy ? 'Borrando…' : 'Borrar tarea'}</button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}

function FilaDeTarea({ tarea, hoy, enCaso, onMarcar, onEditar, onBorrar }: {
  tarea: Tarea
  hoy: string
  enCaso?: boolean
  onMarcar: (hecha: boolean) => Promise<void>
  onEditar?: () => void
  onBorrar?: () => void
}) {
  const session = useSession()
  /** Lo que se acaba de tocar, hasta que el servidor contesta. */
  const [marcando, setMarcando] = useState<boolean>()
  const nombre = useRef<HTMLSpanElement>(null)
  const { tipo, titulo, nota, caso, responsable, vencimiento, situacion, hecha, permisos } = tarea
  const estaHecha = marcando ?? situacion === 'hecha'
  const ajeno = session.privado && session.casoAbierto?.id !== caso.id ? 'is-private' : undefined
  const variasPersonas = (session.sesion?.estudio.integrantes ?? 1) > 1

  async function marcar(valor: boolean, casilla: HTMLElement) {
    if (marcando !== undefined) return
    // La pluma acompaña y no hace esperar: la tarea se guarda en el momento.
    if (valor && nombre.current) {
      const texto = nombre.current
      void import('../../lib/pluma').then((p) => (p.vienePluma() ? p.tildarYTachar(casilla, texto) : undefined)).catch(() => undefined)
    }
    setMarcando(valor)
    await onMarcar(valor)
    setMarcando(undefined)
  }

  return (
    <li id={`fila-${tarea.id}`} className="tarea" data-situacion={estaHecha ? 'hecha' : situacion}>
      <label className="tarea-marca">
        <input type="checkbox" checked={estaHecha} disabled={!permisos.completar} onChange={(event) => void marcar(event.target.checked, event.target)} />
        <span className="visually-hidden">Hecha: {titulo}</span>
      </label>
      <div className="tarea-cuerpo">
        <p className={`tarea-nombre ${ajeno ?? ''}`}><span ref={nombre} className="tachable">{titulo}</span></p>
        <p className="tarea-datos">
          {tipo === 'revision' && <StatusPill tone="prescribed">Revisión</StatusPill>}
          {!enCaso && (
            <span className={ajeno}>
              <Link to={`/casos/${caso.id}`} className="text-link underline">{caso.nombre}</Link>
              {caso.cliente && caso.cliente.nombre !== caso.nombre && <> · {caso.cliente.nombre}</>}
            </span>
          )}
          {responsable
            ? variasPersonas && <span><UserRound aria-hidden="true" size={14} strokeWidth={1.9} /> <span className="visually-hidden">Responsable: </span>{responsable.nombre}</span>
            : !estaHecha && <StatusPill tone="warning">Sin responsable</StatusPill>}
        </p>
        {nota && <p className={`tarea-nota ${ajeno ?? ''}`}>{nota}</p>}
        {vencimiento && (
          <p className="tarea-fuente">
            Fecha puesta por {vencimiento.puesto_por?.nombre ?? 'alguien que ya no está en el estudio'} {whenModified(vencimiento.puesto_el)}. Origen: {origenes[vencimiento.origen].toLowerCase()}
            {vencimiento.detalle && <span className={ajeno}> ({vencimiento.detalle})</span>}
          </p>
        )}
        {hecha && <p className="tarea-fuente">{tipo === 'revision' ? 'Lo revisó' : 'La hizo'} {hecha.por?.nombre ?? 'alguien que ya no está en el estudio'} {whenModified(hecha.cuando)}</p>}
      </div>
      <p className="tarea-vence">
        {vencimiento && <>
          {!estaHecha && <strong>{cuandoVence(vencimiento.fecha, hoy)}</strong>}
          <time dateTime={vencimiento.fecha}>{fechaConDia(vencimiento.fecha)}</time>
        </>}
      </p>
      <span className="tarea-menu no-print">
        {(onEditar || onBorrar) && (
          <RowMenu label={`Más acciones de ${titulo}`}>
            {onEditar && <button type="button" className="fila-menu-opcion" onClick={onEditar}><Pencil aria-hidden="true" size={15} /> Editar o reasignar</button>}
            {onBorrar && <button type="button" className="fila-menu-opcion" onClick={onBorrar}><Trash2 aria-hidden="true" size={15} /> Borrar</button>}
          </RowMenu>
        )}
      </span>
    </li>
  )
}

/** El número entra de nuevo cada vez que cambia. */
const Conteo = ({ de }: { de: number }) => <span key={de} className="tareas-conteo">{de}</span>

/**
 * Filas de tareas en uno o más grupos (E4-04). Completar se hace en el lugar: la fila queda tachada donde estaba y se
 * puede desmarcar. Editar y borrar van en el menú, solo para quien puede cambiar el caso.
 */
export function ListaDeTareas({ grupos, hoy, enCaso, onCambio, onBorrada, onRecargar }: Acciones & {
  grupos: { id: string; titulo?: string; filas: Fila[] }[]
}) {
  const { conSesion, sesion } = useSession()
  const [abierta, setAbierta] = useState<{ tarea: Tarea; accion: 'editar' | 'borrar' }>()
  const raiz = useRef<HTMLDivElement>(null)
  // La pluma se pide antes, para que llegue junto con el toque.
  useEffect(() => { if (gestosPermitidos()) import('../../lib/pluma').catch(() => undefined) }, [])
  const guarda = puedeGuardar(sesion)

  async function marcar(tarea: Tarea, hecha: boolean) {
    try {
      onCambio(await conSesion((repo) => repo.tareas.completar(tarea.id, hecha)))
      showToast(hecha ? `Tarea hecha: ${tarea.titulo}` : `Tarea pendiente otra vez: ${tarea.titulo}`)
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos cambiar la tarea.', 'error')
      if (problem instanceof CasosError && ['NO_ENCONTRADO', 'SIN_PERMISO'].includes(problem.codigo)) onRecargar()
    }
  }

  /** El menú se cierra al elegir: al volver del diálogo, el foco va a la fila y no al principio de la página. */
  function cerrar() {
    const id = abierta?.tarea.id
    setAbierta(undefined)
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      const fila = id ? document.getElementById(`fila-${id}`)?.querySelector<HTMLElement>('.tarea-menu button') : undefined
      ;(fila ?? raiz.current)?.focus()
    })
  }

  return (
    <div ref={raiz} tabIndex={-1} className="tareas">
      {grupos.map(({ id, titulo, filas }) => filas.length > 0 && (
        <section key={id} aria-labelledby={titulo ? `grupo-${id}` : undefined} className="tareas-grupo" data-grupo={id}>
          {titulo && <h3 id={`grupo-${id}`} className="tareas-titulo">{titulo} <Conteo de={filas.filter(({ tarea }) => tarea.situacion !== 'hecha').length} /></h3>}
          <ul role="list" className="tareas-lista">
            {filas.map(({ tarea }) => (
              <FilaDeTarea key={tarea.id} tarea={tarea} hoy={hoy} enCaso={enCaso} onMarcar={(hecha) => marcar(tarea, hecha)}
                onEditar={tarea.permisos.editar && guarda ? () => setAbierta({ tarea, accion: 'editar' }) : undefined}
                onBorrar={tarea.permisos.editar ? () => setAbierta({ tarea, accion: 'borrar' }) : undefined} />
            ))}
          </ul>
        </section>
      ))}
      {abierta?.accion === 'editar' && (
        <TareaDialogo tarea={abierta.tarea} hoy={hoy} onConflicto={onRecargar} onClose={cerrar}
          onListo={(tarea) => { onCambio(tarea); showToast('Tarea guardada') }} />
      )}
      {abierta?.accion === 'borrar' && (
        <BorrarTarea tarea={abierta.tarea} onClose={cerrar}
          onBorrar={async () => {
            await conSesion((repo) => repo.tareas.borrar(abierta.tarea.id))
            onBorrada(abierta.tarea.id)
            showToast('Tarea borrada')
          }} />
      )}
    </div>
  )
}
