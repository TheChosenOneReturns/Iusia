import '../../styles/casos.css'
import { ArrowRight, ChevronRight, ContactRound, FolderOpen, Link2, Link2Off, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Marcado } from '../../components/ui/Marcado'
import { useDataVersion } from '../../api/useDataVersion'
import { Vineta } from '../../components/brand/Vineta'
import { Dialogo } from '../../components/ui/Dialogo'
import { PageHeader } from '../../components/ui/PageHeader'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { StatusPill } from '../../components/ui/StatusPill'
import { stageInfo } from '../../lib/caso/caseThreadRoutes'
import { cambiarFicha } from '../../lib/casos/ficha'
import { useSession } from '../../lib/casos/session'
import { caseState, puedeGuardar, type CasoResumen, type Cliente, type ClienteResumen, type Repositorio } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { lastStage, tramiteLabels, useEmpezarCaso, useOpenCase } from '../casos/caseActions'
import { marcaReservado, stateLabels, stateTones, useRequireSession, whenModified } from '../casos/piezas'
import { RowMenu } from '../casos/RowMenu'
import { ClienteDialogo } from './ClienteDialogo'
import { buscarClientes, contiene, formatCuil, homonimos } from './cuil'

const casosDe = (cantidad: number) => (cantidad === 1 ? '1 caso' : `${cantidad} casos`)

/** Trae algo del estudio al entrar y cada vez que se pide. Mientras vuelve a traer, queda lo anterior. */
function useDelEstudio<T>(listo: boolean, traer: (repo: Repositorio) => Promise<T>) {
  const { conSesion } = useSession()
  const [datos, setDatos] = useState<T>()
  const [error, setError] = useState('')
  const recargar = useCallback(() => conSesion(traer).then(
    (nuevos) => { setDatos(nuevos); setError('') },
    (problem: unknown) => setError(problem instanceof Error ? problem.message : 'No pudimos traer los datos.'),
  ), [conSesion, traer])
  useEffect(() => { if (listo) void recargar() }, [listo, recargar])
  return { datos, error, recargar }
}

const traerClientes = (repo: Repositorio) => repo.clientes.listar()

/** Los clientes del estudio (DESIGN.md §11.18): buscar, crear y entrar a la ficha de cada uno. */
export function ClientesPage() {
  const session = useSession()
  const navigate = useNavigate()
  const gate = useRequireSession('/clientes')
  const { datos: clientes, error } = useDelEstudio(gate.ready, traerClientes)
  const [texto, setTexto] = useState('')
  const [creando, setCreando] = useState(false)
  if (gate.redirect) return gate.redirect

  const visibles = buscarClientes(clientes ?? [], texto)
  const guarda = puedeGuardar(session.sesion)
  const nuevo = (etiqueta: string) => (
    <button type="button" className="inicio-primario" disabled={!clientes || !guarda} onClick={() => setCreando(true)}>{etiqueta}</button>
  )

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={ContactRound} title="Clientes" vineta="legajos" actions={nuevo('Nuevo cliente')}>
        Las personas que atiende {session.sesion?.estudio.nombre ?? 'tu estudio'}, cada una con todos sus casos.
      </PageHeader>
      {!guarda && <p className="callout-banner is-warning m-0">La suscripción del estudio está vencida: podés ver los clientes, pero no crear ni cambiar datos.</p>}

      <section aria-labelledby="clientes-lista" className="surface table-card grid min-w-0 gap-4 p-4 sm:p-6">
        <h2 id="clientes-lista" className="sr-only">Lista de clientes</h2>
        <div className="casos-controles">
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="clientes-buscar">
            Buscar por nombre o CUIL
            <input id="clientes-buscar" type="search" value={texto} onChange={(event) => setTexto(event.target.value)}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-sm font-normal text-slate-950" />
          </label>
          <p role="status" className="m-0 self-end text-xs text-slate-600">
            {clientes ? `${visibles.length} de ${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}` : ''}
          </p>
        </div>
        {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
        {!clientes && !error && <CalculatingState label="Trayendo los clientes" />}
        {clientes?.length === 0 && (
          <div className="state-empty grid justify-items-start gap-3 p-4">
            <StateIllustration name="expediente-vacio" size={112} />
            <p className="m-0 font-semibold text-slate-900">Todavía no cargaste clientes</p>
            <p className="m-0 max-w-[60ch] text-sm text-slate-700">
              Creá uno acá, o abrí un caso guardado y elegí «Cliente y responsable»: Iusia propone crearlo con el nombre del caso.
            </p>
            {nuevo('Crear el primero')}
          </div>
        )}
        {clientes && clientes.length > 0 && (
          <div className="data-table-wrap">
            <table className="data-table casos-tabla">
              <caption className="sr-only">Clientes del estudio</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-start">Cliente</th>
                  <th scope="col" className="text-start">CUIL</th>
                  <th scope="col" className="text-start">Casos</th>
                  <th scope="col" className="text-end">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((cliente) => {
                  const ajeno = session.privado && session.casoAbierto?.cliente?.id !== cliente.id
                  const ir = () => navigateWithTransition((to) => void navigate(to), '/clientes', `/clientes/${cliente.id}`)
                  return (
                    <tr key={cliente.id} className="casos-fila" onClick={(event) => { if (!(event.target as HTMLElement).closest('a')) ir() }}>
                      <th scope="row" className="text-start">
                        <Link to={`/clientes/${cliente.id}`} className={`font-semibold text-link underline ${ajeno ? 'is-private' : ''}`}>{cliente.nombre}</Link>
                        {homonimos(clientes, cliente.nombre, cliente.id).length > 0 && (
                          <span className="block text-xs font-normal text-slate-600">Hay otro cliente con este nombre</span>
                        )}
                      </th>
                      <td data-celda="etapa" className={ajeno ? 'is-private' : undefined}>{cliente.cuil ? formatCuil(cliente.cuil) : <span className="text-slate-600">Sin CUIL</span>}</td>
                      <td data-celda="modificado">{casosDe(cliente.casos)}</td>
                      <td data-celda="estado" className="text-end"><ChevronRight aria-hidden="true" size={18} className="inline text-slate-600" /></td>
                    </tr>
                  )
                })}
                {visibles.length === 0 && (
                  <tr><td colSpan={4} className="table-empty">
                    <StateIllustration name="sin-coincidencias" size={88} />
                    <span>Ningún cliente coincide con la búsqueda.</span>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {creando && clientes && (
        <ClienteDialogo clientes={clientes} onClose={() => setCreando(false)}
          onListo={(cliente) => {
            showToast(`Cliente creado: ${cliente.nombre}`)
            void navigate(`/clientes/${cliente.id}`)
          }} />
      )}
    </div>
  )
}

/** Suma al cliente casos que ya existían y no tenían ninguno. Los que se llaman parecido van primero. */
function VincularCasos({ cliente, casos, onListo, onClose }: { cliente: Cliente; casos: CasoResumen[]; onListo: () => void; onClose: () => void }) {
  const session = useSession()
  const [elegidos, setElegidos] = useState<string[]>([])
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const apellido = cliente.nombre.split(/[\s,]+/)[0]
  const parecido = (caso: CasoResumen) => Number(contiene(caso.nombre, apellido))
  const sueltos = casos.filter((caso) => !caso.cliente && caso.permisos.editar).sort((a, b) => parecido(b) - parecido(a))
  const visibles = sueltos.filter((caso) => contiene(caso.nombre, texto) || elegidos.includes(caso.id))

  async function guardar(event: FormEvent<HTMLFormElement>, cerrar: () => void) {
    event.preventDefault()
    if (busy || elegidos.length === 0) return
    setBusy(true)
    setError('')
    const faltan = [...elegidos]
    try {
      for (const caso of sueltos.filter(({ id }) => elegidos.includes(id))) {
        await cambiarFicha(session, caso, { cliente_id: cliente.id })
        faltan.splice(faltan.indexOf(caso.id), 1)
      }
      showToast(elegidos.length === 1 ? 'Caso vinculado' : `${elegidos.length} casos vinculados`)
      onListo()
      cerrar()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos vincular los casos.')
      setElegidos(faltan)
      onListo()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialogo id="vincular" ancho onClose={onClose}>
      {(cerrar) => (
        <form method="dialog" className="grid gap-4" onSubmit={(event) => void guardar(event, cerrar)}>
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><Link2 aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="vincular-titulo" className="surface-heading m-0">Vincular casos</h2>
          </div>
          <p id="vincular-detalle" className="m-0 text-sm text-slate-700">
            Elegí los casos de <strong>{cliente.nombre}</strong>. Solo aparecen los que no tienen cliente y podés cambiar. Lo cargado y los resultados quedan como están.
          </p>
          {sueltos.length === 0 ? <p className="m-0 font-semibold text-slate-900">No hay casos sin cliente que puedas cambiar.</p> : (
            <>
              <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="vincular-buscar">
                Buscar caso por nombre
                <input id="vincular-buscar" type="search" value={texto} autoComplete="off" onChange={(event) => setTexto(event.target.value)}
                  className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
              </label>
              <fieldset className="cliente-opciones">
                <legend className="sr-only">Casos sin cliente</legend>
                {visibles.map((caso) => (
                  <label key={caso.id} className="cliente-opcion">
                    <input type="checkbox" checked={elegidos.includes(caso.id)}
                      onChange={(event) => setElegidos((antes) => event.target.checked ? [...antes, caso.id] : antes.filter((id) => id !== caso.id))} />
                    <span><strong>{caso.nombre}</strong><small>{tramiteLabels[caso.tramite]} · modificado {whenModified(caso.modificado)}</small></span>
                  </label>
                ))}
                {visibles.length === 0 && <p className="m-0 p-3 text-sm text-slate-700">Ningún caso coincide con la búsqueda.</p>}
              </fieldset>
            </>
          )}
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            {sueltos.length > 0 && (
              <button type="submit" className="inicio-primario" aria-disabled={busy || elegidos.length === 0}>
                {busy ? 'Vinculando…' : elegidos.length > 1 ? `Vincular ${elegidos.length} casos` : 'Vincular'}
              </button>
            )}
          </div>
        </form>
      )}
    </Dialogo>
  )
}

function BorrarCliente({ cliente, onListo, onClose }: { cliente: Cliente; onListo: () => void; onClose: () => void }) {
  const { conSesion } = useSession()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function borrar() {
    if (busy) return
    setBusy(true)
    try {
      await conSesion((repo) => repo.clientes.borrar(cliente.id))
      onListo()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos borrar el cliente.')
      setBusy(false)
    }
  }
  return (
    <Dialogo id="borrar-cliente" onClose={onClose}>
      {(cerrar) => (
        <div className="grid gap-4">
          <h2 id="borrar-cliente-titulo" className="surface-heading m-0">¿Borrar a {cliente.nombre}?</h2>
          <p id="borrar-cliente-detalle" className="m-0 text-sm text-slate-700">
            Se borran su nombre y sus datos de contacto, y no se puede deshacer.{' '}
            {cliente.casos > 0
              ? <strong>{cliente.casos === 1 ? 'Su caso queda guardado, sin cliente.' : `Sus ${cliente.casos} casos quedan guardados, sin cliente.`}</strong>
              : 'No tiene casos activos.'}
          </p>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="button" className="casos-accion is-peligro" aria-disabled={busy} onClick={() => void borrar()}>
              <Trash2 aria-hidden="true" size={15} /> {busy ? 'Borrando…' : 'Borrar cliente'}
            </button>
          </div>
        </div>
      )}
    </Dialogo>
  )
}

/** Todo lo de la ficha se pide junto: el cliente, los casos del estudio y los otros clientes, para avisar repetidos. */
interface Ficha {
  cliente: Cliente
  casos: CasoResumen[]
  clientes: ClienteResumen[]
}

/** Ficha del cliente (DESIGN.md §11.18): sus datos y sus casos, para abrir, sumar o quitar. */
export function ClientePage() {
  const { id = '' } = useParams()
  const session = useSession()
  const navigate = useNavigate()
  const vigente = useDataVersion()
  const openCase = useOpenCase()
  const empezarCaso = useEmpezarCaso()
  const gate = useRequireSession(`/clientes/${id}`)
  const traer = useCallback(async (repo: Repositorio): Promise<Ficha> => {
    const [cliente, casos, clientes] = await Promise.all([repo.clientes.obtener(id), repo.casos.listar(), repo.clientes.listar()])
    return { cliente, casos, clientes }
  }, [id])
  const { datos, error, recargar } = useDelEstudio(gate.ready, traer)
  const [dialogo, setDialogo] = useState<'editar' | 'vincular' | 'borrar'>()
  const cerrar = () => setDialogo(undefined)

  if (gate.redirect) return gate.redirect
  const volver = <Link to="/clientes" className="text-sm font-semibold text-link underline">Volver a los clientes</Link>
  if (error && !datos) return <div className="grid justify-items-start gap-3"><p role="alert" className="callout-banner is-danger m-0">{error}</p>{volver}</div>
  if (!datos || datos.cliente.id !== id) return <CalculatingState label="Abriendo la ficha" />

  const { cliente } = datos
  const suyos = datos.casos.filter((caso) => caso.cliente?.id === cliente.id)
  const guarda = puedeGuardar(session.sesion)
  const conResponsable = (session.sesion?.estudio.integrantes ?? 1) > 1

  async function abrir(caso: CasoResumen) {
    try {
      await openCase(await session.conSesion((repo) => repo.casos.obtener(caso.id)))
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos abrir el caso.', 'error')
    }
  }

  async function desvincular(caso: CasoResumen) {
    try {
      const suelto = await cambiarFicha(session, caso, { cliente_id: null })
      await recargar()
      showToast(`«${caso.nombre}» quedó sin cliente`, 'info', {
        label: 'Deshacer',
        onClick: () => void cambiarFicha(session, suelto, { cliente_id: cliente.id }).then(recargar),
      })
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos desvincular el caso.', 'error')
    }
  }

  async function nuevoCaso() {
    if (await empezarCaso({ cliente: { id: cliente.id, nombre: cliente.nombre } })) {
      navigateWithTransition((to) => void navigate(to), `/clientes/${id}`, '/caso')
    }
  }

  const dato = (rotulo: string, valor?: ReactNode) => (
    <div>
      <dt>{rotulo}</dt>
      <dd>{valor ?? <span className="text-slate-600">Sin cargar</span>}</dd>
    </div>
  )

  return (
    <div className="grid min-w-0 gap-6">
      <header className="con-vineta caso-portada-encabezado grid gap-2">
        <Vineta grabado="legajos" />
        {volver}
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0"><Marcado clave={cliente.id} espera={420}>{cliente.nombre}</Marcado></h1>
        <p className="m-0 text-slate-700">Cliente · {casosDe(suyos.length)}</p>
      </header>
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}

      <section aria-labelledby="cliente-datos" className="surface grid gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cliente-datos" className="surface-heading m-0">Datos</h2>
          <span className="flex flex-wrap items-center gap-1.5">
            <button type="button" className="casos-accion" disabled={!guarda} onClick={() => setDialogo('editar')}><Pencil aria-hidden="true" size={15} /> Editar</button>
            {session.sesion?.rol === 'titular' && (
              <RowMenu label="Más acciones del cliente">
                <button type="button" className="fila-menu-opcion" onClick={() => setDialogo('borrar')}><Trash2 aria-hidden="true" size={15} /> Borrar cliente</button>
              </RowMenu>
            )}
          </span>
        </div>
        <dl className="cliente-datos m-0">
          {dato('CUIL', cliente.cuil && formatCuil(cliente.cuil))}
          {dato('Teléfono', cliente.telefono && <a href={`tel:${cliente.telefono.replace(/[^\d+]/g, '')}`} className="text-link underline">{cliente.telefono}</a>)}
          {dato('Correo', cliente.correo && <a href={`mailto:${cliente.correo}`} className="text-link underline">{cliente.correo}</a>)}
          {cliente.nota && <div className="es-ancho"><dt>Nota</dt><dd className="whitespace-pre-line">{cliente.nota}</dd></div>}
        </dl>
      </section>

      <section aria-labelledby="cliente-casos" className="surface table-card grid min-w-0 gap-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cliente-casos" className="surface-heading m-0">Casos</h2>
          {guarda && (
            <span className="flex flex-wrap gap-2">
              <button type="button" className="inicio-secundario" onClick={() => setDialogo('vincular')}><Link2 aria-hidden="true" size={16} /> Vincular un caso</button>
              <button type="button" className="inicio-primario" onClick={() => void nuevoCaso()}>Nuevo caso <ArrowRight aria-hidden="true" size={16} /></button>
            </span>
          )}
        </div>
        {suyos.length === 0 ? (
          <p className="m-0 max-w-[60ch] text-slate-700">Todavía no tiene casos. Empezá uno, o vinculá los que ya guardaste: no hay que volver a cargarlos.</p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table casos-tabla">
              <caption className="sr-only">Casos de {cliente.nombre}</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-start">Caso</th>
                  <th scope="col" className="text-start">Etapa</th>
                  <th scope="col" className="text-start">Estado</th>
                  {conResponsable && <th scope="col" className="text-start">Responsable</th>}
                  <th scope="col" className="text-start">Modificado</th>
                  <th scope="col" className="text-end">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {suyos.map((caso) => {
                  const estado = caseState(caso, vigente)
                  const etapa = lastStage(caso)
                  return (
                    <tr key={caso.id}>
                      <th scope="row" className="text-start">
                        <Link to={`/casos/${caso.id}`} className="font-semibold text-link underline">{caso.nombre}</Link>
                        {marcaReservado(caso)}
                        <span className="block text-xs font-normal text-slate-600">{tramiteLabels[caso.tramite]}</span>
                      </th>
                      <td data-celda="etapa">{etapa ? stageInfo[etapa].label : 'Sin calcular'}</td>
                      <td data-celda="estado"><StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill></td>
                      {conResponsable && <td data-celda="responsable">{caso.responsable.nombre}</td>}
                      <td data-celda="modificado" className="text-sm text-slate-700">{whenModified(caso.modificado)}</td>
                      <td data-celda="acciones">
                        <span className="flex flex-wrap items-center justify-end gap-1.5">
                          <button type="button" className="casos-accion" onClick={() => void abrir(caso)} aria-label={`Abrir ${caso.nombre}`}><FolderOpen aria-hidden="true" size={15} /> Abrir</button>
                          {guarda && caso.permisos.editar && (
                            <RowMenu label={`Más acciones de ${caso.nombre}`}>
                              <button type="button" className="fila-menu-opcion" onClick={() => void desvincular(caso)}><Link2Off aria-hidden="true" size={15} /> Quitar de este cliente</button>
                            </RowMenu>
                          )}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialogo === 'editar' && (
        <ClienteDialogo cliente={cliente} clientes={datos.clientes} onClose={cerrar}
          onListo={(nuevo) => {
            const abierto = session.casoAbierto
            if (abierto?.cliente?.id === nuevo.id) session.setCasoAbierto({ ...abierto, cliente: { id: nuevo.id, nombre: nuevo.nombre } })
            void recargar()
          }} />
      )}
      {dialogo === 'vincular' && <VincularCasos cliente={cliente} casos={datos.casos} onListo={() => void recargar()} onClose={cerrar} />}
      {dialogo === 'borrar' && (
        <BorrarCliente cliente={cliente} onClose={cerrar}
          onListo={() => {
            const abierto = session.casoAbierto
            if (abierto?.cliente?.id === cliente.id) session.setCasoAbierto({ ...abierto, cliente: null })
            showToast(`Cliente borrado: ${cliente.nombre}`, 'info')
            void navigate('/clientes', { replace: true })
          }} />
      )}
    </div>
  )
}
