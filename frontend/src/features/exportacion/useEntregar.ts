import { useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import { resultadosEstanGuardados } from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import type { DatosDeEntrega } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { versionDelCalculo } from './versionDelCalculo'

/**
 * Imprimir o descargar completa la etapa de entrega del hilo (DESIGN.md §9.3) y, si los resultados ya están guardados,
 * el servidor anota quién generó qué (E4-05). Un cálculo sin guardar no se anota: el papel no sería el del caso.
 * El documento no espera al servidor: si la anotación falla, sale igual y se avisa.
 */
export function useEntregar() {
  const markStage = useMarkStage()
  const store = useCaseStore()
  const { casoAbierto, conSesion } = useSession()
  return (alcance: DatosDeEntrega['alcance'], formato: DatosDeEntrega['formato'], ruta = window.location.pathname) => {
    markStage('entrega', ruta)
    if (!store || !casoAbierto || casoAbierto.permisos?.emitir === false || !resultadosEstanGuardados(casoAbierto.id, store.snapshot())) return
    const version = versionDelCalculo(store)
    conSesion((repo) => repo.entregas.registrar(casoAbierto.id, { alcance, formato, ...(version ? { version_calculo: version } : {}) }), { reingresar: false })
      .catch(() => showToast('El documento salió bien, pero no pudimos anotar la entrega en el caso.', 'info'))
  }
}
