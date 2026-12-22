import { createContext } from 'react'
import { useCaseStore } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import { selloVigente, separar, type ConstanciaCitada, type Etapa } from '../../lib/casos/resultados'

/** Dentro del expediente cada hoja ya lleva su constancia arriba: el resultado embebido no la repite. */
export const EnElExpediente = createContext(false)

/** Se está mirando lo que se entregó y no el caso abierto (E4-03): no se ofrece nada que actúe sobre el caso. */
export const EsUnaCopia = createContext(false)

/**
 * Las constancias de unas etapas, solo si el resultado en memoria es el que se selló al guardar el caso: un cálculo
 * nuevo sin guardar no lleva el código del anterior.
 */
export function useConstanciasVigentes(etapas: readonly Etapa[]): ConstanciaCitada[] {
  const store = useCaseStore()
  const sellos = useSession().casoAbierto?.sellos
  if (!store || !sellos || etapas.length === 0) return []
  const actuales = separar(store.snapshot()).resultados
  return etapas.flatMap((etapa) => selloVigente(sellos, etapa, actuales[etapa])?.constancias ?? [])
}
