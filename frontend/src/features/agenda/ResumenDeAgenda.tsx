import { useEffect, useState } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { useSession } from '../../lib/casos/session'
import type { Tarea } from '../../lib/casos/types'
import { cuantas } from './textos'

/**
 * En Inicio, junto a la fecha: lo vencido y lo de hoy que le toca a la persona o que no tiene quien lo haga. Sin nada
 * de eso, no aparece. No pide reingresar: es un atajo, no una pantalla.
 */
export function ResumenDeAgenda() {
  const { estado, sesion, conSesion } = useSession()
  const [tareas, setTareas] = useState<Tarea[]>([])
  const yo = sesion?.usuario.id
  useEffect(() => {
    if (estado !== 'activa') return
    let vigente = true
    conSesion((repo) => repo.tareas.pendientes(), { reingresar: false }).then((lista) => { if (vigente) setTareas(lista.tareas) }, () => undefined)
    return () => { vigente = false }
  }, [estado, conSesion])

  const mias = tareas.filter(({ responsable }) => !responsable || responsable.id === yo)
  const vencidas = mias.filter(({ situacion }) => situacion === 'vencida').length
  const hoy = mias.filter(({ situacion }) => situacion === 'hoy').length
  if (!vencidas && !hoy) return null
  return (
    <ShellLink to="/agenda" className="inicio-agenda" data-vencidas={vencidas > 0 || undefined}>
      {[vencidas && cuantas(vencidas, 'tarea vencida', 'tareas vencidas'), hoy && (vencidas ? `${hoy} para hoy` : cuantas(hoy, 'tarea para hoy', 'tareas para hoy'))].filter(Boolean).join(' y ')}
    </ShellLink>
  )
}
