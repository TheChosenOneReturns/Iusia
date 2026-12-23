import { useCallback } from 'react'
import { useCaseStore } from '../../lib/caso/caseStore'
import { useEmpezarCaso } from '../casos/caseActions'
import { exampleRequest, loadIntoWizard } from '../inicio/quickCase'

/**
 * Carga el caso ficticio del contrato para practicar. Antes cuida el caso que haya (E1-06): si la persona decide
 * volver a él, devuelve `false` y no cambia nada. Con `carga.ejemplo` el caso no se guarda, ni solo ni a mano.
 */
export function useCasoDeEjemplo() {
  const store = useCaseStore()
  const empezarCaso = useEmpezarCaso()
  return useCallback(async () => {
    if (!store || !(await empezarCaso())) return false
    loadIntoWizard(store, exampleRequest)
    // Con la solicitud lista se puede mirar cualquier paso de la carga y las pantallas que parten del caso.
    store.load({ 'carga.ejemplo': true, 'carga.nombre': 'Caso de ejemplo', 'carga.solicitud': exampleRequest })
    return true
  }, [store, empezarCaso])
}
