import { Vineta } from '../../components/brand/Vineta'
import { PageHeader } from '../../components/ui/PageHeader'
import { ArrowRight, Check, ChevronDown, Clock, FolderOpen, MoreHorizontal, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useDataVersion } from '../../api/useDataVersion'
import { StatusPill } from '../../components/ui/StatusPill'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { caseStages } from '../../lib/caso/caseStore'
import { mainPath, stageInfo } from '../../lib/caso/caseThreadRoutes'
import { antesDeDejarElCaso } from '../../lib/casos/salida'
import { useSession } from '../../lib/casos/session'
import { caseState, puedeGuardar, type Caso, type CasoResumen } from '../../lib/casos/types'
import { diasRestantesPapelera, DIAS_RETENCION_PAPELERA, etiquetaVencimientoPapelera } from '../../lib/casos/papelera'
import { etapaDelHilo, type Etapa } from '../../lib/casos/resultados'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { lastStage, caseEntryPath, tramiteLabels, useEmpezarCaso, useOpenCase } from './caseActions'
import { CuentaCorriente } from './CuentaCorriente'

const stateLabels = { borrador: 'Borrador', calculado: 'Calculado', desactualizado: 'Desactualizado' } as const
const stateTones = { borrador: 'prescribed', calculado: 'official', desactualizado: 'warning' } as const

const absolute = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' })
const relative = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })

function whenModified(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
  const text = Math.abs(minutes) < 60 ? relative.format(minutes, 'minute')
    : Math.abs(minutes) < 60 * 24 ? relative.format(Math.round(minutes / 60), 'hour')
      : relative.format(Math.round(minutes / 1440), 'day')
  return <time dateTime={iso} title={absolute.format(new Date(iso))}>{text}</time>
}

/** Las pantallas de casos piden sesión; sin ella, llevan a ingresar y vuelven acá. */
function useRequireSession(path: string) {
  const session = useSession()
  if (session.estado === 'cargando') return { ready: false, redirect: null }
  if (session.estado === 'sin-sesion') return { ready: false, redirect: <Navigate to={`/ingresar?volver=${encodeURIComponent(path)}`} replace /> }
  return { ready: true, redirect: null }
}

/** Lista de casos (DESIGN.md §8.7): buscar, filtrar, abrir y papelera con retención automática de 10 días. */
export function CasosPage() {
  const session = useSession()
  const gate = useRequireSession('/casos')
  const vigente = useDataVersion()
  const openCase = useOpenCase()
  const empezarCaso = useEmpezarCaso()
  const navigate = useNavigate()
  const [casos, setCasos] = useState<CasoResumen[]>()
  const [papelera, setPapelera] = useState<CasoResumen[]>()
  const [vista, setVista] = useState<'activos' | 'papelera'>('activos')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filtro, setFiltro] = useState<'todos' | keyof typeof stateLabels>('todos')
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

  const visibles = useMemo(() => (casos ?? []).filter((caso) => {
    if (query.trim() && !caso.nombre.toLowerCase().includes(query.trim().toLowerCase())) return false
    return filtro === 'todos' || caseState(caso, vigente) === filtro
  }), [casos, query, filtro, vigente])

  const visiblesPapelera = useMemo(() => (papelera ?? []).filter((caso) => {
    if (query.trim() && !caso.nombre.toLowerCase().includes(query.trim().toLowerCase())) return false
    return true
  }), [papelera, query])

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

  async function emptyTrash() {
    if (!papelera || papelera.length === 0) return
    try {
      await conSesion(async (repo) => {
        for (const item of papelera) {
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
              className="casos-pestana"
              onClick={() => setVista('papelera')}
            >
              <Trash2 aria-hidden="true" size={15} strokeWidth={1.85} />
              <span>Papelera</span>
              <span className="casos-pestana-conteo">{papelera?.length ?? 0}</span>
            </button>
          </div>

          {vista === 'papelera' && papelera && papelera.length > 0 && (
            <button type="button" className="casos-accion is-peligro" onClick={() => void emptyTrash()}>
              <Trash2 aria-hidden="true" size={15} /> Vaciar papelera
            </button>
          )}
        </div>

        <div className="casos-controles">
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-buscar">
            Buscar por nombre
            <input id="casos-buscar" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-sm font-normal text-slate-950" />
          </label>
          {vista === 'activos' && (
            <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="casos-estado">
              Estado
              <div className="campo-desplegable">
                <select id="casos-estado" value={filtro} onChange={(event) => setFiltro(event.target.value as typeof filtro)}
                  className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                  <option value="todos">Todos</option>
                  {Object.entries(stateLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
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
                  <th scope="col" className="text-start">Etapa</th>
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
                        <Link to={`/casos/${caso.id}`} className={`font-semibold text-link underline ${ajeno ? 'is-private' : ''}`}>{caso.nombre}</Link>
                        <span className="block text-xs font-normal text-slate-600">{tramiteLabels[caso.tramite]}</span>
                      </th>
                      <td>{etapa ? stageInfo[etapa].label : 'Sin calcular'}</td>
                      <td><StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill></td>
                      {showResponsable && <td className={ajeno ? 'is-private' : undefined}>{caso.responsable.nombre}</td>}
                      <td className="text-sm text-slate-700">{whenModified(caso.modificado)}</td>
                      <td>
                        <span className="flex flex-wrap items-center justify-end gap-1.5">
                          <button type="button" className="casos-accion" onClick={() => void open(caso)} aria-label={`Abrir ${caso.nombre}`}>
                            <FolderOpen aria-hidden="true" size={15} /> {estado === 'borrador' ? 'Continuar carga' : 'Ver resultado'}
                          </button>
                          <RowMenu label={`Más acciones de ${caso.nombre}`}>
                            <button type="button" className="fila-menu-opcion" onClick={() => void moveToTrash(caso)} aria-label={`Mover a la papelera ${caso.nombre}`}>
                              <Trash2 aria-hidden="true" size={15} /> Mover a la papelera
                            </button>
                          </RowMenu>
                        </span>
                      </td>
                    </tr>
                  )
                })}
                {visibles.length === 0 && (
                  <tr><td colSpan={showResponsable ? 6 : 5} className="table-empty">
                    <StateIllustration name="sin-coincidencias" size={88} />
                    <span>Ningún caso coincide con la búsqueda.</span>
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
                            <span className="block text-xs font-normal text-slate-600">{tramiteLabels[caso.tramite]}</span>
                          </th>
                          <td><StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill></td>
                          <td>
                            <StatusPill tone={diasRestantes <= 2 ? 'warning' : 'prescribed'}>
                              {etiquetaVencimientoPapelera(caso)}
                            </StatusPill>
                          </td>
                          <td>
                            <span className="flex flex-wrap items-center justify-end gap-1.5">
                              <button type="button" className="casos-accion" onClick={() => void restore(caso)} aria-label={`Restaurar ${caso.nombre}`}>
                                <RotateCcw aria-hidden="true" size={14} /> Restaurar
                              </button>
                              <button type="button" className="casos-accion is-peligro" onClick={() => void deleteForever(caso)} aria-label={`Eliminar definitivamente ${caso.nombre}`}>
                                <Trash2 aria-hidden="true" size={14} /> Eliminar
                              </button>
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
    </div>
  )
}

/** Un menú de fila: las acciones menos frecuentes (archivar) no compiten con el nombre del caso. */
function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('.fila-menu-opcion')?.focus()
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', close)
    }
  }, [open])
  return (
    <span ref={root} className="fila-menu">
      <button type="button" className="casos-accion is-icono" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal aria-hidden="true" size={16} />
      </button>
      {open && <span role="group" aria-label={label} className="fila-menu-lista" onClick={() => setOpen(false)}>{children}</span>}
    </span>
  )
}

/** Portada del expediente (DESIGN.md §3.1): ficha, etapas hechas y cómo seguir. Recalcular nunca es automático. */
export function CasoPortadaPage() {
  const { id = '' } = useParams()
  const session = useSession()
  const gate = useRequireSession(`/casos/${id}`)
  const vigente = useDataVersion()
  const openCase = useOpenCase()
  const [caso, setCaso] = useState<Caso>()
  const [error, setError] = useState('')
  const conSesion = session.conSesion

  useEffect(() => {
    if (!gate.ready) return
    conSesion((repo) => repo.casos.obtener(id)).then(setCaso).catch((problem: unknown) => {
      setError(problem instanceof Error ? problem.message : 'No pudimos abrir el caso.')
    })
  }, [gate.ready, conSesion, id])

  if (gate.redirect) return gate.redirect
  if (error) return <p role="alert" className="callout-banner is-danger m-0">{error}</p>
  if (!caso) return <CalculatingState label="Abriendo el caso" />

  const estado = caseState(caso, vigente)
  const entry = caseEntryPath(caso)
  const nextStage = mainPath.find((stage) => !caso.snapshot.stages[stage])
  const sealedStages = new Set(Object.keys(caso.sellos ?? {}).map((etapa) => etapaDelHilo[etapa as Etapa].stage))
  return (
    <div className="grid min-w-0 gap-6">
      <header className="con-vineta caso-portada-encabezado grid gap-2">
        <Vineta grabado="legajos" />
        <Link to="/casos" className="text-sm font-semibold text-link underline">Volver a los casos</Link>
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">{caso.nombre}</h1>
        <p className="m-0 flex flex-wrap items-center gap-2 text-slate-700">
          {tramiteLabels[caso.tramite]} · {caso.responsable.nombre} · modificado {whenModified(caso.modificado)}
          <StatusPill tone={stateTones[estado]}>{stateLabels[estado]}</StatusPill>
        </p>
      </header>

      {estado === 'desactualizado' && vigente && (
        <div className="callout-banner is-warning m-0 grid gap-2">
          <p className="m-0 font-medium">
            Este caso se calculó con datos anteriores a los vigentes ({formatPeriodo(vigente)}). Iusia no lo recalcula solo: revisá la carga y volvé a calcular.
          </p>
          <button type="button" className="inicio-primario justify-self-start" onClick={() => void openCase(caso, '/caso', { 'carga.paso': 3 })}>
            <RotateCcw aria-hidden="true" size={16} /> Recalcular desde la revisión
          </button>
        </div>
      )}

      <section aria-labelledby="portada-etapas" className="surface grid gap-4 p-4 sm:p-6">
        <h2 id="portada-etapas" className="surface-heading m-0">Etapas del expediente</h2>
        <ol className="portada-etapas m-0 p-0">
          {caseStages.map((stage) => {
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
              : nextStage
                ? `Abrir y seguir con ${stageInfo[nextStage].label.toLowerCase()}`
                : 'Abrir y continuar'} <ArrowRight aria-hidden="true" size={16} />
          </button>
          <button type="button" className="inicio-secundario" onClick={() => void openCase(caso, '/caso')}>Ir a la carga</button>
        </div>
      </section>

      <CuentaCorriente casoId={caso.id} />
    </div>
  )
}
