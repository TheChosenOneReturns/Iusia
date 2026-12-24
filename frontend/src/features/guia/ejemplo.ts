import { useCallback } from 'react'
import { useCaseStore, type CaseStore } from '../../lib/caso/caseStore'
import { tieneContenido } from '../../lib/casos/autoguardado'
import { POSICION } from '../../lib/casos/contenido'
import { apartar, tomarLoApartado } from '../../lib/guia'
import { useEmpezarCaso } from '../casos/caseActions'
import { exampleRequest, loadIntoWizard } from '../inicio/quickCase'

export const esElEjemplo = (store: CaseStore | null) => store?.get('carga.ejemplo') === true

/** Si la persona tiene algo cargado, en cualquier pantalla. Haber pasado por una, o elegir un paso o una vista, no cuenta. */
export function hayAlgoPropio(store: CaseStore | null) {
  if (!store || esElEjemplo(store)) return false
  const intactos = store.getIniciales()
  return Object.entries(store.snapshot().fields).some(([campo, valor]) => valor !== undefined && !POSICION.has(campo) && !intactos.has(campo))
}

/**
 * Carga el caso ficticio del contrato para practicar. Antes cuida el caso que haya (E1-06): si la persona decide
 * volver a él, devuelve `false` y no cambia nada. Con `carga.ejemplo` el caso no se guarda, ni solo ni a mano.
 */
export function useCasoDeEjemplo() {
  const store = useCaseStore()
  const empezarCaso = useEmpezarCaso()
  return useCallback(async () => {
    if (!store) return false
    const habia = hayAlgoPropio(store) ? store.snapshot() : undefined
    if (!(await empezarCaso())) return false
    if (habia && !tieneContenido(habia.fields)) apartar(habia)
    loadIntoWizard(store, exampleRequest)
    // Con la solicitud lista se puede mirar cualquier paso de la carga y las pantallas que parten del caso.
    store.load({ 'carga.ejemplo': true, 'carga.nombre': 'Caso de ejemplo', 'carga.solicitud': exampleRequest })
    return true
  }, [store, empezarCaso])
}

/** Al terminar, vuelve lo que se había apartado. Devuelve `true` si había algo. */
export function devolverLoPropio(store: CaseStore | null) {
  const mio = tomarLoApartado()
  if (!mio || !store || hayAlgoPropio(store)) return false
  store.restore(mio, { enPantalla: true })
  return true
}
