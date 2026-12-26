import { CalendarDays } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Solapa } from '../../components/ui/Solapa'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, type Caso, type Repositorio } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { ListaDeTareas } from './ListaDeTareas'
import { TareaDialogo } from './TareaDialogo'
import { porVencimiento } from './textos'
import { useTareas } from './useTareas'

/**
 * Las tareas y los vencimientos de un caso, en su portada (E4-04). Lo hecho queda, con quién y cuándo: es parte del
 * expediente. `accesos` cambia cuando cambia quién ve el caso: puede haber dejado tareas sin responsable.
 */
export function TareasDelCaso({ caso, accesos }: { caso: Caso; accesos: number }) {
  const { sesion } = useSession()
  const [creando, setCreando] = useState<'tarea' | 'revision'>()
  const { id, nombre, permisos, archivado, versiones } = caso
  const traer = useCallback((repo: Repositorio) => repo.tareas.delCaso(id), [id])
  const { datos, error, recargar, poner, quitar } = useTareas(true, traer)
  const anterior = useRef(accesos)
  useEffect(() => {
    if (anterior.current === accesos) return
    anterior.current = accesos
    void recargar()
  }, [accesos, recargar])

  const filas = datos?.filas ?? []
  const pendientes = filas.filter(({ lugar }) => lugar !== 'hecha').sort((a, b) => porVencimiento(a.tarea, b.tarea))
  const hechas = filas.filter(({ lugar }) => lugar === 'hecha')
  const puede = permisos.editar && puedeGuardar(sesion)
  /** Sin resultados no hay qué revisar, y con uno pendiente alcanza. */
  const puedePedir = puede && versiones.length > 0 && (sesion?.estudio.integrantes ?? 1) > 1 && !pendientes.some(({ tarea }) => tarea.tipo === 'revision')
  const lista = { hoy: datos?.hoy ?? '', enCaso: true, onCambio: poner, onBorrada: quitar, onRecargar: () => void recargar() }

  return (
    <section aria-labelledby="portada-tareas" className="surface grid gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><CalendarDays aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="portada-tareas" className="surface-heading m-0">Tareas y vencimientos</h2>
        </div>
        {puede && datos && (
          <div className="flex flex-wrap gap-2">
            {puedePedir && <button type="button" className="boton-chico" onClick={() => setCreando('revision')}>Pedir una revisión</button>}
            <button type="button" className="boton-chico" onClick={() => setCreando('tarea')}>Nueva tarea</button>
          </div>
        )}
      </div>
      {archivado && filas.length > 0 && <p className="m-0 text-sm text-slate-700">El caso está en la papelera: sus tareas no aparecen en la agenda.</p>}
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
      {datos && pendientes.length === 0 && (
        <p className="m-0 max-w-[65ch] text-sm text-slate-700">{hechas.length > 0 ? 'No queda nada pendiente.' : 'Todavía no tiene tareas.'}{puede && ' Anotá qué falta hacer, para cuándo y quién se ocupa.'}</p>
      )}
      {pendientes.length > 0 && <ListaDeTareas {...lista} grupos={[{ id: 'pendientes', filas: pendientes }]} />}
      {hechas.length > 0 && (
        <Solapa nombre={<>Hechas ({hechas.length})</>}>
          <ListaDeTareas {...lista} grupos={[{ id: 'hechas', filas: hechas }]} />
        </Solapa>
      )}
      {creando && datos && (
        <TareaDialogo caso={{ id, nombre }} revision={creando === 'revision'} hoy={datos.hoy} onClose={() => setCreando(undefined)} onConflicto={lista.onRecargar}
          onListo={(tarea) => { poner(tarea); showToast(tarea.tipo === 'revision' ? 'Revisión pedida' : 'Tarea creada') }} />
      )}
    </section>
  )
}
