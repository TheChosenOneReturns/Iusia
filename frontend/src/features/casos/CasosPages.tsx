import '../../styles/casos.css'
import { Marcado } from '../../components/ui/Marcado'
import { Vineta } from '../../components/brand/Vineta'
import { PageHeader } from '../../components/ui/PageHeader'
import { ArrowRight, Check, ChevronDown, Clock, ContactRound, FolderOpen, LockKeyhole, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useDataVersion } from '../../api/useDataVersion'
import { StatusPill } from '../../components/ui/StatusPill'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { etapasDelCaso, mainPath, stageInfo } from '../../lib/caso/caseThreadRoutes'
import { actualizarPermisos, enOrden, versionVigente } from '../../lib/casos/autoguardado'
import { antesDeDejarElCaso } from '../../lib/casos/salida'
import { useSession } from '../../lib/casos/session'
import { caseState, CasosError, puedeGuardar, type Caso, type CasoResumen } from '../../lib/casos/types'
import { diasRestantesPapelera, DIAS_RETENCION_PAPELERA, etiquetaVencimientoPapelera } from '../../lib/casos/papelera'
import { etapaDelHilo, type Etapa, type SelloDeEtapa } from '../../lib/casos/resultados'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { avisarSinAnotar } from '../exportacion/useEntregar'
import { navigateWithTransition } from '../../lib/viewTransition'
import { lastStage, caseEntryPath, tramiteLabels, useEmpezarCaso, useOpenCase } from './caseActions'
import { AsignarCaso } from '../clientes/AsignarCaso'
import { contiene } from '../clientes/cuil'
import { TareasDelCaso } from '../agenda/TareasDelCaso'
import { AccesosDelCaso } from './AccesosDelCaso'
import { ActividadDeCasos } from './ActividadDeCasos'
import { CuentaCorriente } from './CuentaCorriente'
import { EntregasDelCaso } from './EntregasDelCaso'
import { marcaReservado, stateLabels, stateTones, useRequireSession, whenModified } from './piezas'
import { RowMenu } from './RowMenu'
import { cumple, esVista, etiquetas } from './senales'

const SIN_CLIENTE = 'sin-cliente'

/** Busca en el nombre del caso y en el de su cliente, sin mirar acentos ni mayúsculas. */
const coincide = (caso: CasoResumen, texto: string) => contiene(caso.nombre, texto) || Boolean(caso.cliente && contiene(caso.cliente.nombre, texto))

/** Personas distintas, por nombre, para un filtro. */
function opciones(personas: { id: string; nombre: string }[]) {
  return [...new Map(personas.map((persona) => [persona.id, persona])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Lista de casos (DESIGN.md §8.7): buscar, filtrar, abrir y papelera con retención automática de 10 días. */
export function CasosPage() {
  const session = useSession()
  /** Los filtros van en la dirección, así una lista se puede volver a abrir. Lo que se busca no: puede ser un nombre. */
  const [filtros, setFiltros] = useSearchParams()
  const busqueda = useLocation().search
  const gate = useRequireSession(`/casos${busqueda}`)
  const vigente = useDataVersion()
  const openCase = useOpenCase()
  const empezarCaso = useEmpezarCaso()
  const navigate = useNavigate()
  const [casos, setCasos] = useState<CasoResumen[]>()
  const [papelera, setPapelera] = useState<CasoResumen[]>()
  const [vista, setVista] = useState<'activos' | 'papelera'>('activos')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [estadoPedido, responsable, cliente] = ['estado', 'responsable', 'cliente'].map((clave) => filtros.get(clave) ?? 'todos')
  const filtro = Object.hasOwn(stateLabels, estadoPedido) ? estadoPedido : 'todos'
  const pedida = filtros.get('ver')
  const vistaElegida = esVista(pedida) ? pedida : null
  const [asignando, setAsignando] = useState<CasoResumen>()
  const conSesion = session.conSesion

  const load = useCallback(() => {
    conSesion(async (repo) => {
      const [activos, enPapelera] = await Promise.all([repo.casos.listar(), repo.casos.listarPapelera()])
      return { activos, enPapelera }
    })
      .then(({ activos, enPapelera }) => {
        setCasos(activos)
        setPapelera(enPapelera)
      })
      .catch((problem: unknown) => {
        setError(problem instanceof Error ? problem.message : 'No pudimos traer los casos.')
      })
  }, [conSesion])

  useEffect(() => {
    if (gate.ready) load()
  }, [gate.ready, load])

  function filtrar(clave: 'estado' | 'responsable' | 'cliente' | 'ver', valor: string | null) {
    setFiltros((antes) => {
      const nuevos = new URLSearchParams(antes)
      if (valor && valor !== 'todos') nuevos.set(clave, valor)
      else nuevos.delete(clave)
      return nuevos
    }, { replace: true })
  }

  // Se ofrece lo que hay en la lista. Si lo elegido ya no está (se quitó de su último caso), vuelve a «Todos».
  const responsables = useMemo(() => opciones((casos ?? []).map((caso) => caso.responsable)), [casos])
  const clientes = useMemo(() => opciones((casos ?? []).flatMap((caso) => caso.cliente ?? [])), [casos])
  const haySueltos = casos?.some((caso) => !caso.cliente)
  const responsableElegido = responsables.some(({ id }) => id === responsable) ? responsable : 'todos'
  const clienteElegido = (cliente === SIN_CLIENTE ? haySueltos : clientes.some(({ id }) => id === cliente)) ? cliente : 'todos'

  /** Lo que muestra la tabla antes de elegir un número: sobre esto se cuenta. */
  const contados = useMemo(() => (casos ?? []).filter((caso) => {
    if (!coincide(caso, query)) return false
    if (responsableElegido !== 'todos' && caso.responsable.id !== responsableElegido) return false
    if (clienteElegido !== 'todos' && (caso.cliente?.id ?? SIN_CLIENTE) !== clienteElegido) return false
    return filtro === 'todos' || caseState(caso, vigente) === filtro
  }), [casos, query, filtro, responsableElegido, clienteElegido, vigente])
  const visibles = useMemo(() => vistaElegida ? contados.filter((caso) => cumple(caso, vistaElegida, vigente)) : contados, [contados, vistaElegida, vigente])

  const visiblesPapelera = useMemo(() => (papelera ?? []).filter((caso) => coincide(caso, query)), [papelera, query])

  if (gate.redirect) return gate.redirect

  /** La lista trae solo el resumen: el caso completo (borrador y resultados) se pide al abrirlo. */
  async function open(caso: CasoResumen) {
    try {
      await openCase(await conSesion((repo) => repo.casos.obtener(caso.id)))
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos abrir el caso.', 'error')
    }
  }

  /** «Nuevo caso» arranca vacío: antes la carga seguía escribiendo sobre el caso que estaba abierto (E1-06). */
  async function nuevo() {
    if (await empezarCaso()) navigateWithTransition((to) => void navigate(to), '/casos', '/caso')
  }

  async function moveToTrash(caso: CasoResumen) {
    const abierto = session.casoAbierto?.id === caso.id
    if (abierto && !(await antesDeDejarElCaso())) return
    try {
      await conSesion((repo) => repo.casos.archivar(caso.id, true))
      if (abierto) await empezarCaso({ descartar: true })
      load()
      showToast(`Caso movido a la papelera: ${caso.nombre}`, 'info', {
        label: 'Deshacer',
        onClick: () => void conSesion((repo) => repo.casos.archivar(caso.id, false)).then(load),
      })
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos mover el caso a la papelera.', 'error')
    }
  }

  async function restore(caso: CasoResumen) {
    try {
      await conSesion((repo) => repo.casos.archivar(caso.id, false))
      load()
      showToast(`Caso restaurado: ${caso.nombre}`)
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos restaurar el caso.', 'error')
    }
  }

  async function deleteForever(caso: CasoResumen) {
    try {
      await conSesion((repo) => repo.casos.eliminarDefinitivo(caso.id))
      if (session.casoAbierto?.id === caso.id) await empezarCaso({ descartar: true })
      load()
      showToast(`Caso eliminado definitivamente: ${caso.nombre}`, 'info')
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos eliminar el caso.', 'error')
    }
  }

  /** Borra el titular: a los demás no se les ofrece vaciar la papelera. */
  const borrables = (papelera ?? []).filter((caso) => caso.permisos.borrar)

  async function emptyTrash() {
    if (borrables.length === 0) return
    try {
      await conSesion(async (repo) => {
        for (const item of borrables) {
          await repo.casos.eliminarDefinitivo(item.id)
        }
      })
      load()
      showToast('Papelera vaciada.', 'info')
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos vaciar la papelera.', 'error')
    }
  }

  const showResponsable = (session.sesion?.estudio.integrantes ?? 1) > 1
  const listaActual = vista === 'activos' ? visibles : visiblesPapelera
  const totalActual = vista === 'activos' ? casos?.length : papelera?.length

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={FolderOpen} title="Casos" vineta="legajos" actions={<button type="button" className="inicio-primario" onClick={() => void nuevo()}>Nuevo caso <ArrowRight aria-hidden="true" size={16} /></button>}>
        Los casos de {session.sesion?.estudio.nombre ?? 'tu estudio'}: buscalos, abrilos donde quedaron o envialos a la papelera.
      </PageHeader>
      {!puedeGuardar(session.sesion) && (
        <p className="callout-banner is-warning m-0">
          La suscripción del estudio está vencida: podés ver, archivar y borrar los casos, pero no crear ni guardar cambios.
        </p>
      )}

      <section aria-labelledby="casos-lista" className="surface table-card grid min-w-0 gap-4 p-4 sm:p-6">
        <h2 id="casos-lista" className="sr-only">Lista de casos</h2>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Secciones de casos" className="casos-pestanas">
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'activos'}
              data-guia="pestana-casos"
              className="casos-pestana"
              onClick={() => setVista('activos')}
            >
              <span>Casos</span>
              <span className="casos-pestana-conteo">{casos?.length ?? 0}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'papelera'}
              data-guia="pestana-papelera"
              className="casos-pestana"
              onClick={() => setVista('papelera')}
            >
              <Trash2 aria-hidden="true" size={15} strokeWidth={1.85} />
              <span>Papelera</span>
              <span className="casos-pestana-conteo">{papelera?.length ?? 0}</span>
            </button>
          </div>

          {vista === 'papelera' && borrables.length > 0 && (
            <button type="button" className="casos-accion is-peligro" onClick={() => void emptyTrash()}>
              <Trash2 aria-hidden="true" size={15} /> Vaciar papelera
            </button>
          )}
        </div>

        {vista === 'activos' && casos && casos.length > 0 && (
          <ActividadDeCasos casos={contados} elegida={vistaElegida} vigente={vigente} onElegir={(nueva) => filtrar('ver', nueva)} />
        )}

        <div className="casos-controles">
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-buscar">
            Buscar por caso o cliente
            <input id="casos-buscar" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-sm font-normal text-slate-950" />
          </label>
          {vista === 'activos' && (
            <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-estado">
              Estado
              <div className="campo-desplegable">
                <select id="casos-estado" value={filtro} onChange={(event) => filtrar('estado', event.target.value)}
                  className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                  <option value="todos">Todos</option>
                  {Object.entries(stateLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
              </div>
            </label>
          )}
          {vista === 'activos' && clientes.length > 0 && (
              <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-cliente">
                Cliente
                <div className="campo-desplegable">
                  <select id="casos-cliente" value={clienteElegido} onChange={(event) => filtrar('cliente', event.target.value)}
                    className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                    <option value="todos">Todos</option>
                    {haySueltos && <option value={SIN_CLIENTE}>Sin cliente</option>}
                    {clientes.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
                </div>
              </label>
          )}
          {vista === 'activos' && responsables.length > 1 && (
              <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-responsable">
                Responsable
                <div className="campo-desplegable">
                  <select id="casos-responsable" value={responsableElegido} onChange={(event) => filtrar('responsable', event.target.value)}
                    className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                    <option value="todos">Todos</option>
                    {responsables.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
                </div>
              </label>
          )}
          <p role="status" className="m-0 self-end text-xs text-slate-600">
            {totalActual !== undefined ? `${listaActual.length} de ${totalActual} casos` : ''}
          </p>
        </div>

        {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
        {(!casos || !papelera) && !error && <CalculatingState label="Trayendo los casos" />}

        {vista === 'activos' && casos && casos.length === 0 && (
          <div className="state-empty grid justify-items-start gap-3 p-4">
            <StateIllustration name="expediente-vacio" size={112} />
            <p className="m-0 font-semibold text-slate-900">Todavía no guardaste casos</p>
            <button type="button" className="inicio-primario" onClick={() => void nuevo()}>Cargar el primero</button>
          </div>
        )}

        {vista === 'activos' && casos && casos.length > 0 && (
          <div className="data-table-wrap">
            <table className="data-table casos-tabla">
              <caption className="sr-only">Casos del estudio</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-start">Caso</th>
                  <th scope="col" data-junta className="text-start">Cliente</th>
                  <th scope="col" data-junta className="text-start">Etapa</th>
                  <th scope="col" className="text-start">Estado</th>
                  {showResponsable && <th scope="col" className="text-start">Responsable</th>}
                  <th scope="col" className="text-start">Modificado</th>
                  <th scope="col" className="text-end">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((caso) => {
                  const estado = caseState(caso, vigente)
                  const etapa = lastStage(caso)
                  // Modo privado: los otros casos se ven desenfocados al compartir pantalla (DESIGN.md §11.2).
                  const ajeno = session.privado && session.casoAbierto?.id !== caso.id
                  return (
                    // Toda la fila abre el caso; el nombre lleva a la portada y «Más acciones» permite enviarlo a la papelera.
                    <tr key={caso.id} className="casos-fila"
                      onClick={(event) => { if (!(event.target as HTMLElement).closest('a, button, [role="group"]')) void open(caso) }}>
                      <th scope="row" className="text-start">
                        <Link to={`/casos/${caso.id}`} state={{ filtros: busqueda }} className={`font-semibold text-link underline ${ajeno ? 'is-private' : ''}`}>{caso.nombre}</Link>
                        {marcaReservado(caso)}
                        <span className="block text-xs font-normal text-slate-600">{tramiteLabels[caso.tramite]}</span>
                        <span className={`casos-abajo ${ajeno ? 'is-private' : ''}`}>{caso.cliente ? caso.cliente.nombre : 'Sin cliente'} · {etapa ? stageInfo[etapa].label : 'Sin calcular'}</span>
                      </th>
                      <td data-celda="cliente" data-junta className={ajeno ? 'is-private' : undefined}>
                        {caso.cliente
                          ? <Link to={`/clientes/${caso.cliente.id}`} className="text-link underline">{caso.cliente.nombre}</Link>
                          : <span className="text-slate-600">Sin cliente</span>}
                      </td>
                      <td data-celda="etapa" data-junta>{etapa ? stageInfo[etapa].label : 'Sin calcular'}</td>
                      <td data-celda="estado">
                        <StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill>
                        {caso.senales.length > 0 && <span className="casos-senales">{etiquetas(caso).join(', ')}</span>}
                      </td>
                      {showResponsable && <td data-celda="responsable" className={ajeno ? 'is-private' : undefined}>{caso.responsable.nombre}</td>}
                      <td data-celda="modificado" className="text-sm text-slate-700">{whenModified(caso.modificado)}</td>
                      <td data-celda="acciones">
                        <span className="flex flex-wrap items-center justify-end gap-1.5">
                          <button type="button" className="casos-accion" onClick={() => void open(caso)} aria-label={`Abrir ${caso.nombre}`}>
                            <FolderOpen aria-hidden="true" size={15} /> {estado !== 'borrador' ? 'Ver resultado' : caso.permisos.editar ? 'Continuar carga' : 'Ver carga'}
                          </button>
                          {caso.permisos.archivar && <RowMenu label={`Más acciones de ${caso.nombre}`}>
                            {puedeGuardar(session.sesion) && caso.permisos.editar && (
                              <button type="button" className="fila-menu-opcion" onClick={() => setAsignando(caso)}>
                                <ContactRound aria-hidden="true" size={15} /> Cliente y responsable
                              </button>
                            )}
                            <button type="button" className="fila-menu-opcion" onClick={() => void moveToTrash(caso)} aria-label={`Mover a la papelera ${caso.nombre}`}>
                              <Trash2 aria-hidden="true" size={15} /> Mover a la papelera
                            </button>
                          </RowMenu>}
                        </span>
                      </td>
                    </tr>
                  )
                })}
                {visibles.length === 0 && (
                  <tr><td colSpan={showResponsable ? 7 : 6} className="table-empty">
                    <StateIllustration name="sin-coincidencias" size={88} />
                    <span>Ningún caso coincide con la búsqueda y los filtros.</span>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {vista === 'papelera' && papelera && (
          <>
            <p className="papelera-aviso m-0">
              <Clock aria-hidden="true" size={15} className="shrink-0" />
              <span>
                Los casos que no se toquen durante más de {DIAS_RETENCION_PAPELERA} días en la papelera se borran automáticamente.
              </span>
            </p>
            {papelera.length === 0 ? (
              <div className="papelera-vacia">
                <Trash2 aria-hidden="true" size={28} strokeWidth={1.6} />
                <p className="m-0 font-semibold text-slate-900">La papelera está vacía</p>
                <p className="m-0 text-sm text-slate-600">
                  Los casos que borres quedan acá {DIAS_RETENCION_PAPELERA} días antes de eliminarse automáticamente.
                </p>
              </div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table casos-tabla">
                  <caption className="sr-only">Papelera de casos</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="text-start">Caso</th>
                      <th scope="col" className="text-start">Estado</th>
                      <th scope="col" className="text-start">Retención</th>
                      <th scope="col" className="text-end">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblesPapelera.map((caso) => {
                      const estado = caseState(caso, vigente)
                      const diasRestantes = diasRestantesPapelera(caso)
                      const ajeno = session.privado && session.casoAbierto?.id !== caso.id
                      return (
                        <tr key={caso.id} className="casos-fila">
                          <th scope="row" className="text-start">
                            <span className={`font-semibold text-slate-900 ${ajeno ? 'is-private' : ''}`}>{caso.nombre}</span>
                            {marcaReservado(caso)}
                            <span className="block text-xs font-normal text-slate-600">{tramiteLabels[caso.tramite]}</span>
                          </th>
                          <td data-celda="estado"><StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill></td>
                          <td data-celda="modificado">
                            <StatusPill tone={diasRestantes <= 2 ? 'warning' : 'prescribed'}>
                              {etiquetaVencimientoPapelera(caso)}
                            </StatusPill>
                          </td>
                          <td data-celda="acciones">
                            <span className="flex flex-wrap items-center justify-end gap-1.5">
                              {caso.permisos.archivar && <button type="button" className="casos-accion" onClick={() => void restore(caso)} aria-label={`Restaurar ${caso.nombre}`}>
                                <RotateCcw aria-hidden="true" size={14} /> Restaurar
                              </button>}
                              {caso.permisos.borrar && <button type="button" className="casos-accion is-peligro" onClick={() => void deleteForever(caso)} aria-label={`Eliminar definitivamente ${caso.nombre}`}>
                                <Trash2 aria-hidden="true" size={14} /> Eliminar
                              </button>}
                              {!caso.permisos.archivar && <span className="text-sm text-slate-600">Lo lleva {caso.responsable.nombre}</span>}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                    {visiblesPapelera.length === 0 && (
                      <tr><td colSpan={4} className="table-empty">
                        <StateIllustration name="sin-coincidencias" size={88} />
                        <span>Ningún caso en papelera coincide con la búsqueda.</span>
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
      {asignando && <AsignarCaso caso={asignando} onListo={load} onClose={() => setAsignando(undefined)} />}
    </div>
  )
}

/** Portada del expediente (DESIGN.md §3.1): ficha, etapas hechas y cómo seguir. Recalcular nunca es automático. */
export function CasoPortadaPage() {
  const { id = '' } = useParams()
  const session = useSession()
  const gate = useRequireSession(`/casos/${id}`)
  /** Vuelve a la lista como estaba filtrada. */
  const { state: origen } = useLocation() as { state: { filtros?: string } | null }
  const vigente = useDataVersion()
  const openCase = useOpenCase()
  const navigate = useNavigate()
  const [caso, setCaso] = useState<Caso>()
  const [error, setError] = useState<{ texto: string; codigo?: string }>()
  const [asignando, setAsignando] = useState(false)
  /** Sube cuando cambia quién ve el caso: sus tareas pueden haber quedado sin responsable. */
  const [accesos, setAccesos] = useState(0)
  /** Sube con cada descarga desde la portada, que también es una entrega. */
  const [entregas, setEntregas] = useState(0)
  const conSesion = session.conSesion

  useEffect(() => {
    if (!gate.ready) return
    conSesion((repo) => repo.casos.obtener(id)).then(setCaso).catch((problem: unknown) => {
      setError({
        texto: problem instanceof Error ? problem.message : 'No pudimos abrir el caso.',
        codigo: problem instanceof CasosError ? problem.codigo : undefined,
      })
    })
  }, [gate.ready, conSesion, id])

  if (gate.redirect) return gate.redirect
  if (error) {
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="callout-banner is-danger m-0">{error.texto}</p>
        {/* La misma explicación para los dos motivos: decir cuál es revelaría que el caso existe (E4-02). */}
        {error.codigo === 'NO_ENCONTRADO' && <p className="m-0 max-w-prose text-slate-700">Puede que se haya borrado o que no tengas acceso. Si lo necesitás, pedíselo a quien lo lleva o al titular del estudio.</p>}
        <Link to="/casos" className="text-sm font-semibold text-link underline">Volver a los casos</Link>
      </div>
    )
  }
  if (!caso) return <CalculatingState label="Abriendo el caso" />

  /** Lo que cambió en la portada vale también para el caso que está abierto. */
  function cambio(nuevo: Caso) {
    setCaso(nuevo)
    actualizarPermisos(session, nuevo)
  }

  /** Quien pasa un caso reservado a otra persona puede dejar de verlo: no queda en una pantalla que ya no es suya. */
  async function reasignado(nuevo: Caso) {
    if (!nuevo.permisos.editar && nuevo.reservado) {
      try {
        await conSesion((repo) => repo.casos.obtener(id))
      } catch (problem) {
        if (problem instanceof CasosError && problem.codigo === 'NO_ENCONTRADO') {
          showToast(`«${nuevo.nombre}» ahora lo lleva ${nuevo.responsable.nombre}. Es reservado: ya no lo ves.`, 'info')
          void navigate('/casos', { replace: true })
          return
        }
      }
    }
    setCaso(nuevo)
    setAccesos((veces) => veces + 1)
  }

  /** El documento sellado de un resultado vigente es una entrega como cualquier otra; el de uno viejo, no. */
  async function descargado(constanciaId: string, formato: 'pdf' | 'xlsx') {
    const sellos = Object.entries(caso?.sellos ?? {}) as [Etapa, SelloDeEtapa][]
    const etapa = sellos.find(([, { constancias }]) => constancias.some((constancia) => constancia.id === constanciaId))?.[0]
    if (!caso?.permisos.emitir || !etapa) return
    // Los dos criterios del haber van en la misma sección.
    const seccion = etapa === 'comparacion' ? 'haber_inicial' : etapa
    try {
      await enOrden(() => conSesion((repo) => repo.entregas.registrar(id, { alcance: 'resultado', seccion, formato }, versionVigente(id, caso.version)), { reingresar: false }))
      setEntregas((veces) => veces + 1)
    } catch (problema) {
      avisarSinAnotar(problema)
    }
  }

  const estado = caseState(caso, vigente)
  const editable = caso.permisos.editar
  const entry = caseEntryPath(caso)
  const nextStage = mainPath.find((stage) => !caso.snapshot.stages[stage])
  const sealedStages = new Set(Object.keys(caso.sellos ?? {}).map((etapa) => etapaDelHilo[etapa as Etapa].stage))
  return (
    <div className="grid min-w-0 gap-6">
      <header className="con-vineta caso-portada-encabezado grid gap-2">
        <Vineta grabado="legajos" />
        <Link to={`/casos${origen?.filtros ?? ''}`} className="text-sm font-semibold text-link underline">Volver a los casos</Link>
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0"><Marcado clave={caso.id} espera={420}>{caso.nombre}</Marcado></h1>
        <p className="m-0 flex flex-wrap items-center gap-2 text-slate-700">
          {tramiteLabels[caso.tramite]} · modificado {whenModified(caso.modificado)}
          <StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill>
          {caso.reservado && <StatusPill tone="warning" icon={LockKeyhole}>Reservado</StatusPill>}
        </p>
        <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
          <span>Cliente: {caso.cliente
            ? <Link to={`/clientes/${caso.cliente.id}`} className="font-semibold text-link underline">{caso.cliente.nombre}</Link>
            : <strong>sin asignar</strong>}</span>
          <span>Responsable: <strong>{caso.responsable.nombre}</strong></span>
          {puedeGuardar(session.sesion) && editable && (
            <button type="button" className="casos-accion" onClick={() => setAsignando(true)}>
              <ContactRound aria-hidden="true" size={15} /> {caso.cliente ? 'Cambiar' : 'Asignar cliente'}
            </button>
          )}
        </p>
      </header>

      {!editable && (
        <p className="callout-banner is-warning m-0">
          <span><strong>Solo lectura.</strong> Lo lleva {caso.responsable.nombre}. Podés abrirlo, descargar sus constancias y guardar una copia. Para cambiarlo, pedile acceso.</span>
        </p>
      )}

      {estado === 'desactualizado' && vigente && (
        <div className="callout-banner is-warning m-0 grid gap-2">
          <p className="m-0 font-medium">
            Este caso se calculó con datos anteriores a los vigentes ({formatPeriodo(vigente)}). Iusia no lo recalcula solo: {editable ? 'revisá la carga y volvé a calcular.' : `lo tiene que recalcular ${caso.responsable.nombre}.`}
          </p>
          {editable && <button type="button" className="inicio-primario justify-self-start" onClick={() => void openCase(caso, '/caso', { 'carga.paso': 3 })}>
            <RotateCcw aria-hidden="true" size={16} /> Recalcular desde la revisión
          </button>}
        </div>
      )}

      <section aria-labelledby="portada-etapas" className="surface grid gap-4 p-4 sm:p-6">
        <h2 id="portada-etapas" className="surface-heading m-0">Etapas del expediente</h2>
        <ol className="portada-etapas m-0 p-0">
          {etapasDelCaso(caso.snapshot.stages).map((stage) => {
            const record = caso.snapshot.stages[stage]
            const outdated = record?.versionDatos && vigente && record.versionDatos < vigente
            const isNext = stage === nextStage
            return (
              <li key={stage} data-done={record ? '' : undefined} data-next={isNext || undefined}>
                <span className="portada-etapa-marca" aria-hidden="true">{record ? <Check size={13} strokeWidth={2.5} /> : null}</span>
                <span className="font-semibold text-slate-900">{stageInfo[stage].label}</span>
                <span className="text-sm text-slate-700">
                  {record
                    ? <>Hecha {whenModified(record.at)}{record.versionDatos && <> · datos de {formatPeriodo(record.versionDatos)}</>}</>
                    : 'Pendiente'}
                </span>
                {isNext && <span className="case-thread-next">Siguiente</span>}
                {sealedStages.has(stage) && (
                  <span className="portada-etapa-sello"><ShieldCheck aria-hidden="true" size={13} strokeWidth={2} /> Con constancia</span>
                )}
                {outdated && <StatusPill tone="warning">Desactualizado</StatusPill>}
                {record && (record.path ?? stageInfo[stage].path) && (
                  <button
                    type="button"
                    className="casos-accion ms-auto"
                    onClick={() => void openCase(caso, record.path ?? stageInfo[stage].path)}
                  >
                    Abrir
                  </button>
                )}
              </li>
            )
          })}
        </ol>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="inicio-primario" onClick={() => void openCase(caso, entry)}>
            {entry !== '/caso'
              ? 'Ver resultado'
              : !editable ? 'Ver la carga' : nextStage
                ? `Abrir y seguir con ${stageInfo[nextStage].label.toLowerCase()}`
                : 'Abrir y continuar'} <ArrowRight aria-hidden="true" size={16} />
          </button>
          {(editable || entry !== '/caso') && <button type="button" className="inicio-secundario" onClick={() => void openCase(caso, '/caso')}>Ir a la carga</button>}
        </div>
      </section>

      <TareasDelCaso caso={caso} accesos={accesos} />
      <AccesosDelCaso caso={caso} onCambio={cambio} onAccesos={() => setAccesos((veces) => veces + 1)} />
      <EntregasDelCaso caso={caso} veces={entregas} />
      <CuentaCorriente casoId={caso.id} onDescarga={(constanciaId, formato) => void descargado(constanciaId, formato)} />
      {asignando && <AsignarCaso caso={caso} onListo={(nuevo) => void reasignado(nuevo)} onClose={() => setAsignando(false)} />}
    </div>
  )
}
