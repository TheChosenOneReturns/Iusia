import { createContext, useContext, useSyncExternalStore } from 'react'

/** El mes que se está mirando, el que quedó fijado y desde dónde se eligió. */
export interface MesLeido { mes?: string; origen?: 'grafico' | 'planilla'; fijo?: string; vez: number }

/**
 * Une un gráfico con su planilla (DESIGN.md §21.1bw): el mes que se recorre en uno se marca en el otro. Vive fuera de React
 * porque cambia con cada movimiento del mouse: la planilla marca su fila sin volver a dibujarse.
 */
export function crearMesLeido() {
  let estado: MesLeido = { vez: 0 }
  const oyentes = new Set<() => void>()
  const poner = (cambio: Partial<MesLeido>) => {
    const nuevo = { ...estado, ...cambio }
    if (nuevo.mes === estado.mes && nuevo.origen === estado.origen && nuevo.fijo === estado.fijo && nuevo.vez === estado.vez) return
    estado = nuevo
    oyentes.forEach((avisar) => avisar())
  }
  return {
    leer: () => estado,
    escuchar: (avisar: () => void) => { oyentes.add(avisar); return () => { oyentes.delete(avisar) } },
    mirar: (mes: string | undefined, origen: MesLeido['origen']) => poner({ mes, origen }),
    /** Fijarlo dos veces lo suelta. */
    fijar: (mes: string | undefined) => poner({ fijo: mes === estado.fijo ? undefined : mes, vez: estado.vez + 1 }),
  }
}

export type EnlaceDeMeses = ReturnType<typeof crearMesLeido>
export const MesLeidoContext = createContext<EnlaceDeMeses | null>(null)
export const useEnlaceDeMeses = () => useContext(MesLeidoContext)

const nada: MesLeido = { vez: 0 }
const sinAviso = () => () => undefined
export function useMesLeido(): MesLeido {
  const enlace = useEnlaceDeMeses()
  return useSyncExternalStore(enlace?.escuchar ?? sinAviso, enlace?.leer ?? (() => nada), () => nada)
}
