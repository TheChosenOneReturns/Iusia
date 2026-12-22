import { useEffect, useId, useState, type FormEvent } from 'react'
import { ChevronDown, ContactRound } from 'lucide-react'
import { Dialogo } from '../../components/ui/Dialogo'
import { cambiarFicha } from '../../lib/casos/ficha'
import { useSession } from '../../lib/casos/session'
import type { Caso, CasoResumen, ClienteResumen, Integrante } from '../../lib/casos/types'
import { buscarClientes, formatCuil, homonimos } from './cuil'

const NUEVO = 'nuevo'
const NINGUNO = 'ninguno'
/** Cuántos clientes se ofrecen a la vez: con más, se busca. */
const A_LA_VISTA = 6

/**
 * El cliente y el responsable de un caso (T-201). No toca lo cargado ni los resultados. Si el caso no tiene cliente,
 * propone crear uno con el nombre del caso: hasta ahora ahí iba el nombre de la persona.
 */
export function AsignarCaso({ caso, onListo, onClose }: { caso: CasoResumen; onListo: (caso: Caso) => void; onClose: () => void }) {
  const session = useSession()
  const { conSesion } = session
  const grupo = useId()
  const [clientes, setClientes] = useState<ClienteResumen[]>()
  const [integrantes, setIntegrantes] = useState<Integrante[]>([])
  const [texto, setTexto] = useState('')
  const [elegido, setElegido] = useState(caso.cliente?.id ?? NINGUNO)
  const [responsable, setResponsable] = useState(caso.responsable.id)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let vigente = true
    conSesion((repo) => Promise.all([repo.clientes.listar(), repo.estudio.integrantes()])).then(
      ([lista, personas]) => {
        if (!vigente) return
        setClientes(lista)
        setIntegrantes(personas)
      },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer los clientes.') },
    )
    return () => { vigente = false }
  }, [conSesion])

  const nombreNuevo = texto.trim() || caso.nombre
  const encontrados = buscarClientes(clientes ?? [], texto)
  // El elegido no desaparece al buscar otro: así se ve qué se va a guardar.
  const actual = clientes?.find(({ id }) => id === elegido)
  const visibles = encontrados.slice(0, A_LA_VISTA)
  if (actual && !visibles.includes(actual)) visibles.unshift(actual)
  const { gestionar } = caso.permisos
  /** Lo pasa a otra persona alguien que después no lo va a poder cambiar (E4-02). */
  const loDeja = responsable !== caso.responsable.id && session.sesion?.rol !== 'titular' && responsable !== session.sesion?.usuario.id
  const iguales = homonimos(clientes ?? [], nombreNuevo).length

  async function guardar(event: FormEvent<HTMLFormElement>, cerrar: () => void) {
    event.preventDefault()
    if (busy || !clientes) return
    setBusy(true)
    setError('')
    try {
      const cliente = elegido === NINGUNO ? null
        : elegido === NUEVO ? (await conSesion((repo) => repo.clientes.crear({ nombre: nombreNuevo }))).id
          : elegido
      // Si el caso falla después de crear el cliente, el próximo intento usa el mismo.
      if (elegido === NUEVO && cliente) {
        setClientes(await conSesion((repo) => repo.clientes.listar()))
        setElegido(cliente)
      }
      const cambios = {
        ...(cliente !== (caso.cliente?.id ?? null) ? { cliente_id: cliente } : {}),
        ...(responsable !== caso.responsable.id ? { responsable_id: responsable } : {}),
      }
      if (Object.keys(cambios).length) onListo(await cambiarFicha(session, caso, cambios))
      cerrar()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos guardar los cambios.')
    } finally {
      setBusy(false)
    }
  }

  const opcion = (valor: string, contenido: React.ReactNode) => (
    <label key={valor} className="cliente-opcion">
      <input type="radio" name={grupo} value={valor} checked={elegido === valor} onChange={() => setElegido(valor)} />
      <span>{contenido}</span>
    </label>
  )

  return (
    <Dialogo id="asignar" ancho onClose={onClose}>
      {(cerrar) => (
        <form method="dialog" className="grid gap-4" onSubmit={(event) => void guardar(event, cerrar)}>
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><ContactRound aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="asignar-titulo" className="surface-heading m-0">Cliente y responsable</h2>
          </div>
          <p id="asignar-detalle" className="m-0 text-sm text-slate-700">Caso: <strong>{caso.nombre}</strong>. Lo cargado y los resultados quedan como están.</p>
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="asignar-buscar">
            Buscar cliente por nombre o CUIL
            <input id="asignar-buscar" type="search" value={texto} autoComplete="off" onChange={(event) => setTexto(event.target.value)}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
          </label>
          <fieldset className="cliente-opciones" aria-busy={!clientes && !error}>
            <legend className="sr-only">Cliente</legend>
            {visibles.map((cliente) => opcion(cliente.id, <>
              <strong>{cliente.nombre}</strong>
              <small>{cliente.cuil ? `CUIL ${formatCuil(cliente.cuil)}` : 'Sin CUIL'} · {cliente.casos === 1 ? '1 caso' : `${cliente.casos} casos`}</small>
            </>))}
            {clientes && opcion(NUEVO, <>
              <strong>Crear cliente: {nombreNuevo}</strong>
              {iguales > 0 && <small>Ya hay {iguales === 1 ? 'uno' : iguales} con ese nombre. Si es la misma persona, elegilo de la lista.</small>}
            </>)}
            {opcion(NINGUNO, <strong>Sin cliente</strong>)}
          </fieldset>
          {encontrados.length > A_LA_VISTA && <p role="status" className="m-0 text-sm text-slate-700">Hay {encontrados.length - A_LA_VISTA} más: escribí para encontrarlos.</p>}
          {gestionar && integrantes.length > 1 && (
            <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="asignar-responsable">
              Responsable
              <div className="campo-desplegable">
                <select id="asignar-responsable" value={responsable} onChange={(event) => setResponsable(event.target.value)}
                  className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-base font-normal text-slate-950">
                  {integrantes.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
              </div>
            </label>
          )}
          {loDeja && (
            <p role="status" className="callout-banner is-warning m-0">
              {caso.reservado
                ? 'Es un caso reservado: cuando lo lleve otra persona, dejás de verlo hasta que te dé acceso.'
                : 'Cuando lo lleve otra persona, lo vas a poder ver, pero no cambiar, hasta que te dé acceso.'}
            </p>
          )}
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="inicio-primario" aria-disabled={busy || !clientes}>{busy ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
