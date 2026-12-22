import { ChevronDown, LockKeyhole, LockKeyholeOpen, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialogo } from '../../components/ui/Dialogo'
import { StatusPill } from '../../components/ui/StatusPill'
import { useSession } from '../../lib/casos/session'
import type { AccesosCaso, Caso, Integrante, NivelAcceso } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'

type Nivel = NivelAcceso | 'ninguno'

const puede: Record<Nivel, string> = { ninguno: 'No lo ve', lectura: 'Lo ve', edicion: 'Lo ve y lo cambia' }

const lista = new Intl.ListFormat('es-AR', { type: 'conjunction' })

/** Antes de cambiar quién ve el caso, dice con nombres quién lo va a ver (E4-02). */
function CambiarReserva({ caso, reservar, conAcceso, integrantes, onConfirmar, onClose }: {
  caso: Caso
  reservar: boolean
  conAcceso: string[]
  integrantes: Integrante[]
  onConfirmar: () => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirmar(cerrar: () => void) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onConfirmar()
      cerrar()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos guardar el cambio.')
      setBusy(false)
    }
  }
  return (
    <Dialogo id="reserva" onClose={onClose}>
      {(cerrar) => (
        <div className="grid gap-4">
          <h2 id="reserva-titulo" className="surface-heading m-0">{reservar ? '¿Reservar este caso?' : '¿Abrirlo a todo el estudio?'}</h2>
          <div id="reserva-detalle" className="grid gap-2 text-sm text-slate-700">
            {reservar ? (
              <>
                <p className="m-0">Solo lo {conAcceso.length === 1 ? 'va' : 'van'} a ver <strong>{lista.format(conAcceso)}</strong>. Al resto deja de aparecerle en la lista y en las búsquedas.</p>
                {caso.cliente && <p className="m-0">El nombre y los datos de contacto de {caso.cliente.nombre} los sigue viendo todo el estudio.</p>}
                <p className="m-0">Si alguien que deja de verlo tenía tareas pendientes, quedan sin responsable.</p>
                <p className="m-0">Lo que ya descargaron o copiaron no se puede retirar.</p>
              </>
            ) : (
              <p className="m-0">Lo van a ver las {integrantes.length} personas del estudio, con sus resultados y constancias. Lo siguen cambiando las mismas que ahora.</p>
            )}
          </div>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="button" className="inicio-primario" aria-disabled={busy} onClick={() => void confirmar(cerrar)}>
              {busy ? 'Guardando…' : reservar ? 'Reservar' : 'Abrir al estudio'}
            </button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}

/**
 * Quién puede ver y cambiar el caso (E4-02, DESIGN.md §11.4). Lo maneja quien lo lleva o el titular; los demás lo
 * leen. No aparece en un estudio de una sola persona, salvo que el caso haya quedado reservado.
 */
export function AccesosDelCaso({ caso, onCambio, onAccesos }: { caso: Caso; onCambio: (caso: Caso) => void; onAccesos: () => void }) {
  const { conSesion, sesion } = useSession()
  const [datos, setDatos] = useState<{ accesos: AccesosCaso; integrantes: Integrante[] }>()
  const [error, setError] = useState('')
  /** Se decide al abrirlo: mientras el diálogo se cierra, el caso ya cambió y el texto no tiene que cambiar con él. */
  const [dialogo, setDialogo] = useState<'reservar' | 'abrir'>()
  /** Los cambios salen de a uno y en orden: con el teclado, un desplegable cambia en cada flecha. */
  const cola = useRef<Promise<unknown>>(Promise.resolve())
  const hace = (sesion?.estudio.integrantes ?? 1) > 1 || caso.reservado
  const { id, reservado, responsable, permisos } = caso

  useEffect(() => {
    if (!hace) return
    let vigente = true
    conSesion((repo) => Promise.all([repo.casos.accesos(id), repo.estudio.integrantes()])).then(
      ([accesos, integrantes]) => { if (vigente) setDatos({ accesos, integrantes }) },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer los accesos.') },
    )
    return () => { vigente = false }
    // Al cambiar quién lo lleva, su acceso anterior deja de hacer falta: se vuelve a pedir.
  }, [conSesion, hace, id, responsable.id])

  if (!hace) return null

  const nivelDe = (persona: Integrante): Nivel => datos?.accesos.accesos.find(({ usuario }) => usuario.id === persona.id)?.nivel ?? (reservado ? 'ninguno' : 'lectura')
  const fijo = (persona: Integrante) => persona.id === responsable.id ? 'Lleva el caso' : persona.rol === 'titular' ? 'Titular del estudio' : undefined
  // Primero quienes siempre pueden; después, por nombre.
  const personas = [...datos?.integrantes ?? []]
    .sort((a, b) => Number(Boolean(fijo(b))) - Number(Boolean(fijo(a))) || a.nombre.localeCompare(b.nombre, 'es'))
    .filter((persona) => permisos.gestionar || fijo(persona) || nivelDe(persona) !== 'ninguno')

  function anotar(accesos: AccesosCaso) {
    setDatos((antes) => antes && { ...antes, accesos })
  }

  function cambiar(persona: Integrante, nivel: Nivel) {
    if (!datos) return
    const antes = datos.accesos
    // En un caso abierto, «Lo ve» es lo que ya puede cualquiera: no hace falta un acceso.
    const pedido = nivel === 'ninguno' || (nivel === 'lectura' && !reservado) ? null : nivel
    const otros = antes.accesos.filter(({ usuario }) => usuario.id !== persona.id)
    anotar({ ...antes, accesos: pedido ? [...otros, { usuario: { id: persona.id, nombre: persona.nombre }, nivel: pedido, otorgado_por: null, desde: '' }] : otros })
    setError('')
    cola.current = cola.current.then(() => conSesion((repo) => repo.casos.darAcceso(id, persona.id, pedido))).then(
      (accesos) => { anotar(accesos); onAccesos(); showToast(`${persona.nombre}: ${puede[nivel].toLowerCase()}`) },
      async (problem: unknown) => {
        setError(problem instanceof Error ? problem.message : 'No pudimos cambiar el acceso.')
        // Lo que se ve tiene que ser lo que quedó, no lo que se pidió.
        await conSesion((repo) => repo.casos.accesos(id)).then(anotar, () => anotar(antes))
      },
    )
  }

  async function cambiarReserva(reservar: boolean) {
    const accesos = await conSesion((repo) => repo.casos.reservar(id, reservar))
    anotar(accesos)
    onCambio({ ...caso, reservado: accesos.reservado })
    onAccesos()
    showToast(accesos.reservado ? 'Caso reservado' : 'Caso abierto a todo el estudio')
  }

  return (
    <section aria-labelledby="portada-accesos" className="surface grid gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="surface-icon"><Users aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="portada-accesos" className="surface-heading m-0">Quién puede verlo y cambiarlo</h2>
          <StatusPill tone={reservado ? 'warning' : 'prescribed'} icon={reservado ? LockKeyhole : undefined}>{reservado ? 'Reservado' : 'Abierto al estudio'}</StatusPill>
        </div>
        {permisos.gestionar && datos && (
          <button type="button" className="casos-accion" onClick={() => setDialogo(reservado ? 'abrir' : 'reservar')}>
            {reservado ? <LockKeyholeOpen aria-hidden="true" size={15} /> : <LockKeyhole aria-hidden="true" size={15} />}
            {reservado ? 'Abrir al estudio' : 'Reservar'}
          </button>
        )}
      </div>
      <p className="m-0 max-w-[65ch] text-sm text-slate-700">
        {reservado ? 'Solo lo ven las personas con acceso.' : 'Lo ve todo el estudio.'} Lo cambian quien lo lleva, el titular y las personas que ellos elijan.
      </p>
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
      {datos && (
        <ul role="list" className="accesos-lista">
          {personas.map((persona) => {
            const nivel = nivelDe(persona)
            const motivo = fijo(persona)
            return (
              <li key={persona.id}>
                <span className="accesos-persona">
                  <strong>{persona.nombre}{persona.id === sesion?.usuario.id && ' (vos)'}</strong>
                  {motivo && <small>{motivo}</small>}
                </span>
                {motivo || !permisos.gestionar ? <span className="accesos-nivel">{motivo ? puede.edicion : puede[nivel]}</span> : (
                  <span className="campo-desplegable">
                    <select aria-label={`Acceso de ${persona.nombre}`} value={nivel} onChange={(event) => cambiar(persona, event.target.value as Nivel)}
                      className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                      {(reservado ? ['ninguno', 'lectura', 'edicion'] as const : ['lectura', 'edicion'] as const).map((valor) => <option key={valor} value={valor}>{puede[valor]}</option>)}
                    </select>
                    <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {dialogo && datos && (
        <CambiarReserva caso={caso} reservar={dialogo === 'reservar'} integrantes={datos.integrantes} onConfirmar={() => cambiarReserva(dialogo === 'reservar')} onClose={() => setDialogo(undefined)}
          conAcceso={datos.integrantes.filter((persona) => fijo(persona) || datos.accesos.accesos.some(({ usuario }) => usuario.id === persona.id)).map(({ nombre }) => nombre)} />
      )}
    </section>
  )
}
