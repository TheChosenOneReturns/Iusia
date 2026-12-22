import { useCallback, useEffect, useState } from 'react'
import { useSession } from '../../lib/casos/session'
import type { Repositorio, SituacionTarea, Tarea } from '../../lib/casos/types'

/** Una tarea en la pantalla. `lugar` es el grupo donde se la vio: al completarla o reabrirla no salta. */
export interface Fila {
  tarea: Tarea
  lugar: SituacionTarea
}

interface Traidas {
  hoy: string
  tareas: Tarea[]
}

/**
 * Trae tareas al entrar, cuando se pide y al volver a la pestaña: una agenda que quedó abierta desde ayer diría
 * «vence mañana» de algo que vence hoy. Al volver no interrumpe: si falla, queda lo que se veía.
 */
export function useTareas(listo: boolean, traer: (repo: Repositorio) => Promise<Traidas>) {
  const { conSesion } = useSession()
  const [datos, setDatos] = useState<{ hoy: string; filas: Fila[] }>()
  const [error, setError] = useState('')

  const anotar = useCallback(({ hoy, tareas }: Traidas) => {
    setDatos({ hoy, filas: tareas.map((tarea) => ({ tarea, lugar: tarea.situacion })) })
    setError('')
  }, [])
  const recargar = useCallback(() => conSesion(traer).then(anotar, (problem: unknown) => {
    setError(problem instanceof Error ? problem.message : 'No pudimos traer las tareas.')
  }), [conSesion, traer, anotar])

  useEffect(() => {
    if (!listo) return
    let vigente = true
    conSesion(traer).then(
      (traidas) => { if (vigente) anotar(traidas) },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer las tareas.') },
    )
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      conSesion(traer, { reingresar: false }).then((traidas) => { if (vigente) anotar(traidas) }, () => undefined)
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vigente = false
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [listo, conSesion, traer, anotar])

  const poner = useCallback((tarea: Tarea) => setDatos((antes) => antes && {
    ...antes,
    filas: antes.filas.some((fila) => fila.tarea.id === tarea.id)
      ? antes.filas.map((fila) => fila.tarea.id !== tarea.id ? fila : { tarea, lugar: [tarea, fila.tarea].some(({ situacion }) => situacion === 'hecha') ? fila.lugar : tarea.situacion })
      : [...antes.filas, { tarea, lugar: tarea.situacion }],
  }), [])
  const quitar = useCallback((id: string) => setDatos((antes) => antes && { ...antes, filas: antes.filas.filter(({ tarea }) => tarea.id !== id) }), [])
  return { datos, error, setError, recargar, poner, quitar }
}
