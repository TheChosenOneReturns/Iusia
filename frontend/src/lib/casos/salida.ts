import { useSyncExternalStore } from 'react'
import { guardarYa, loPendiente, type Pendiente } from './autoguardado'

/**
 * Dejar el caso sin perder nada en silencio (E1-06): antes de abrir otro, empezar uno nuevo o salir de la cuenta se
 * guarda el borrador y, si todavía queda algo que se perdería, se pregunta.
 */
export interface PreguntaDeSalida extends Pendiente {
  responder: (seguir: boolean) => void
}

let pregunta: PreguntaDeSalida | null = null
const oyentes = new Set<() => void>()

function cambiar(siguiente: PreguntaDeSalida | null) {
  pregunta = siguiente
  for (const oyente of oyentes) oyente()
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}
const leer = () => pregunta

/** La pregunta pendiente, para el diálogo que monta la plataforma. */
export function usePreguntaDeSalida() {
  return useSyncExternalStore(suscribir, leer, leer)
}

/** `true` si se puede dejar el caso: no queda nada por guardar, se guardó, o la persona eligió seguir igual. */
export async function antesDeDejarElCaso(): Promise<boolean> {
  await guardarYa()
  const pendiente = loPendiente()
  if (!pendiente.borrador && !pendiente.resultados) return true
  pregunta?.responder(false)
  return new Promise((resolve) => {
    cambiar({
      ...pendiente,
      responder: (seguir) => {
        cambiar(null)
        resolve(seguir)
      },
    })
  })
}
