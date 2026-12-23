import '../../styles/casos.css'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { PageHeader } from '../../components/ui/PageHeader'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, type Integrante, type Repositorio, type Tarea } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { useRequireSession } from '../casos/piezas'
import { ListaDeTareas } from './ListaDeTareas'
import { TareaDialogo } from './TareaDialogo'
import { cuantas, grupos, porVencimiento, type Grupo } from './textos'
import { useTareas } from './useTareas'

const TODAS = 'todas'
const SIN_RESPONSABLE = 'ninguno'

const traerPendientes = (repo: Repositorio) => repo.tareas.pendientes()

/** Las hechas, de la última a la primera, de a una página: el historial de un estudio puede ser largo. */
function Hechas({ de }: { de: string }) {
  const { conSesion } = useSession()
  const [cursor, setCursor] = useState<string | null>()
  const [buscando, setBuscando] = useState(false)
  const pagina = useCallback((repo: Repositorio, desde?: string) => repo.tareas.hechas({
    ...(de === SIN_RESPONSABLE ? { sinResponsable: true } : de === TODAS ? {} : { responsable: de }), ...(desde ? { cursor: desde } : {}),
  }), [de])
  const primera = useCallback(async (repo: Repositorio) => {
    const lista = await pagina(repo)
    setCursor(lista.siguiente)
    return lista
  }, [pagina])
  const { datos, error, setError, recargar, poner, quitar } = useTareas(true, primera)

  async function mas() {
    if (!cursor || buscando) return
    setBuscando(true)
    try {
      const lista = await conSesion((repo) => pagina(repo, cursor))
      lista.tareas.forEach(poner)
      setCursor(lista.siguiente)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos traer más tareas.')
    } finally {
      setBuscando(false)
    }
  }

  return (
    <>
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
      {!datos && !error && <CalculatingState label="Trayendo las tareas hechas" />}
      {datos?.filas.length === 0 && <p className="m-0 text-slate-700">{de === TODAS ? 'Todavía no hay tareas hechas.' : 'No hay tareas hechas con ese responsable.'}</p>}
      {datos && <ListaDeTareas hoy={datos.hoy} grupos={[{ id: 'hechas', filas: datos.filas }]} onCambio={poner} onBorrada={quitar} onRecargar={() => void recargar()} />}
      {cursor && <button type="button" className="inicio-secundario justify-self-center" aria-disabled={buscando} onClick={() => void mas()}>{buscando ? 'Trayendo…' : 'Ver más'}</button>}
    </>
  )
}

/**
 * La agenda del estudio (E4-04, DESIGN.md §11.19): qué venció, qué es para hoy, qué viene y qué no tiene quien lo
 * haga, en los casos que la persona puede ver. El grupo de cada tarea lo decide el servidor.
 */
export function AgendaPage() {
  const session = useSession()
  const gate = useRequireSession('/agenda')
  const { datos, error, recargar, poner, quitar } = useTareas(gate.ready, traerPendientes)
  const [vista, setVista] = useState<'pendientes' | 'hechas'>('pendientes')
  const [de, setDe] = useState(TODAS)
  const [creando, setCreando] = useState(false)
  const [personas, setPersonas] = useState<Integrante[]>([])
  const varias = (session.sesion?.estudio.integrantes ?? 1) > 1
  const { conSesion } = session
  useEffect(() => {
    if (!gate.ready || !varias) return
    let vigente = true
    // Si falla, el filtro queda con las tres primeras opciones: la agenda se ve igual.
    conSesion((repo) => repo.estudio.integrantes()).then((lista) => { if (vigente) setPersonas(lista) }, () => undefined)
    return () => { vigente = false }
  }, [gate.ready, varias, conSesion])
  if (gate.redirect) return gate.redirect

  const yo = session.sesion?.usuario.id
  const guarda = puedeGuardar(session.sesion)
  const filas = datos?.filas ?? []
  const esDe = ({ responsable }: Tarea) => de === TODAS || (responsable?.id ?? SIN_RESPONSABLE) === de
  const visibles = filas.filter(({ tarea }) => esDe(tarea))
  const pendientes = visibles.filter(({ tarea }) => tarea.situacion !== 'hecha')
  const contar = (grupo: Grupo) => pendientes.filter(({ tarea }) => tarea.situacion === grupo).length
  const sueltas = filas.filter(({ tarea }) => tarea.situacion !== 'hecha' && !tarea.responsable).length
  const [vencidas, paraHoy, proximas] = [contar('vencida'), contar('hoy'), contar('proxima')]
  const resumen = [
    vencidas > 0 && cuantas(vencidas, 'vencida', 'vencidas'),
    paraHoy > 0 && `${paraHoy} para hoy`,
    proximas > 0 && `${proximas} en los próximos 7 días`,
  ].filter(Boolean).join(', ')

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={CalendarDays} title="Agenda" vineta="reloj"
        actions={guarda && <button type="button" className="inicio-primario" disabled={!datos} onClick={() => setCreando(true)}>Nueva tarea</button>}>
        Qué hay que hacer en los casos de {session.sesion?.estudio.nombre ?? 'tu estudio'}, para cuándo y quién se ocupa. Las fechas las pone cada persona: Iusia no calcula plazos.
      </PageHeader>
      {!guarda && <p className="callout-banner is-warning m-0">La suscripción del estudio está vencida: podés ver la agenda y completar tareas, pero no crear ni cambiarlas.</p>}

      <section aria-labelledby="agenda-lista" className="surface grid min-w-0 gap-4 p-4 sm:p-6">
        <h2 id="agenda-lista" className="sr-only">Tareas</h2>
        <div className="agenda-controles">
          <div role="group" aria-label="Qué tareas" className="casos-pestanas">
            {(['pendientes', 'hechas'] as const).map((valor) => (
              <button key={valor} type="button" aria-pressed={vista === valor} className="casos-pestana" onClick={() => setVista(valor)}>{valor === 'pendientes' ? 'Pendientes' : 'Hechas'}</button>
            ))}
          </div>
          {varias && (
            <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="agenda-de">
              Responsable
              <span className="campo-desplegable">
                <select id="agenda-de" value={de} onChange={(event) => setDe(event.target.value)}
                  className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
                  <option value={TODAS}>Todas las personas</option>
                  {yo && <option value={yo}>Mis tareas</option>}
                  <option value={SIN_RESPONSABLE}>Sin responsable</option>
                  {personas.filter(({ id }) => id !== yo).map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
              </span>
            </label>
          )}
        </div>

        {vista === 'hechas' ? <Hechas key={de} de={de} /> : (
          <>
            {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
            {!datos && !error && <CalculatingState label="Trayendo la agenda" />}
            {datos && filas.length > 0 && (
              <div className="agenda-resumen">
                {pendientes.length === 0 && <span className="agenda-sello" aria-hidden="true">Al día</span>}
                <p role="status" className="m-0">{resumen || (pendientes.length > 0 ? 'Nada vencido ni para esta semana.' : 'No queda nada pendiente.')}</p>
                {varias && sueltas > 0 && de !== SIN_RESPONSABLE && (
                  <button type="button" className="casos-accion" onClick={() => setDe(SIN_RESPONSABLE)}>Ver {cuantas(sueltas, 'tarea', 'tareas')} sin responsable</button>
                )}
                {de === SIN_RESPONSABLE && <button type="button" className="casos-accion" onClick={() => setDe(TODAS)}>Ver todas</button>}
              </div>
            )}
            {datos && filas.length === 0 && (
              <div className="state-empty grid justify-items-start gap-3 p-4">
                <StateIllustration name="expediente-vacio" size={112} />
                <p className="m-0 font-semibold text-slate-900">No hay tareas pendientes</p>
                <p className="m-0 max-w-[60ch] text-sm text-slate-700">Anotá lo que falta en cada caso: un turno, una cédula para contestar, un papel que pedir. También podés hacerlo desde la portada del caso.</p>
              </div>
            )}
            {datos && filas.length > 0 && visibles.length === 0 && <p className="m-0 text-slate-700">{de === yo ? 'No tenés tareas pendientes.' : 'No hay tareas pendientes con ese filtro.'}</p>}
            {datos && (
              <ListaDeTareas hoy={datos.hoy} onCambio={poner} onBorrada={quitar} onRecargar={() => void recargar()}
                grupos={Object.entries(grupos).map(([id, titulo]) => ({ id, titulo, filas: visibles.filter(({ lugar }) => lugar === id).sort((a, b) => porVencimiento(a.tarea, b.tarea)) }))} />
            )}
          </>
        )}
      </section>
      {creando && datos && (
        <TareaDialogo hoy={datos.hoy} onClose={() => setCreando(false)} onConflicto={() => void recargar()}
          onListo={(tarea) => { poner(tarea); setVista('pendientes'); if (!esDe(tarea)) setDe(TODAS); showToast('Tarea creada') }} />
      )}
    </div>
  )
}
