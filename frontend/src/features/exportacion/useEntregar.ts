import { useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import { enOrden, guardarYa, resultadosEstanGuardados, versionVigente } from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import { CasosError, type DatosDeEntrega } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { versionDelCalculo } from './versionDelCalculo'

/** Lo que se avisa si una entrega no quedó anotada: el documento ya salió, y eso es lo primero que hay que saber. */
export function avisarSinAnotar(problema: unknown) {
  showToast(problema instanceof CasosError && problema.codigo === 'CONFLICTO'
    ? 'El documento salió bien, pero el caso cambió en otra sesión: la entrega no quedó anotada.'
    : 'El documento salió bien, pero no pudimos anotar la entrega en el caso.', 'info')
}

/**
 * Imprimir o descargar completa la etapa de entrega del hilo (DESIGN.md §9.3) y, si los resultados ya están guardados,
 * el servidor anota quién generó qué y se queda con una copia para volver a abrirlo (E4-03). Un cálculo sin guardar no
 * se anota: el papel no sería el del caso. Tampoco un resultado sin `seccion`, como el de una calculadora: no es parte
 * del caso. El documento no espera al servidor: si la anotación falla, sale igual y se avisa.
 */
export function useEntregar() {
  const markStage = useMarkStage()
  const store = useCaseStore()
  const { casoAbierto, conSesion } = useSession()
  return (
    alcance: DatosDeEntrega['alcance'], formato: DatosDeEntrega['formato'],
    { seccion, ruta = window.location.pathname }: { seccion?: DatosDeEntrega['seccion']; ruta?: string } = {},
  ) => {
    markStage('entrega', ruta)
    if (alcance === 'resultado' && !seccion) return
    if (!store || !casoAbierto || casoAbierto.permisos?.emitir === false || !resultadosEstanGuardados(casoAbierto.id, store.snapshot())) return
    const { id, version } = casoAbierto
    const codigo = versionDelCalculo(store)
    const nota = alcance === 'resumen' || alcance === 'ambos' ? store.get<string | undefined>('entrega.recomendacion')?.trim() : undefined
    const datos: DatosDeEntrega = {
      alcance, ...(alcance === 'resultado' ? { seccion } : {}), formato, ...(codigo ? { version_calculo: codigo } : {}), ...(nota ? { recomendacion: nota } : {}),
    }
    // Primero lo que falte del borrador: el servidor copia lo que tiene guardado. Después, sobre esa misma versión.
    guardarYa()
      .then(() => enOrden(() => conSesion((repo) => repo.entregas.registrar(id, datos, versionVigente(id, version)), { reingresar: false })))
      .catch(avisarSinAnotar)
  }
}
