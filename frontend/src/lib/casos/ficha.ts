import { enOrden, versionVigente, anotarVersion } from './autoguardado'
import type { SessionValue } from './session'
import { CasosError, type CambiosDeFicha, type CasoResumen } from './types'

/**
 * Cambia el cliente o el responsable de un caso (T-201), en orden con el autoguardado.
 *
 * Si otra sesión cambió el caso mientras tanto, se repite sobre su versión: estos dos datos no pisan nada de lo
 * cargado. Pero esa versión no se anota como propia: si el caso está abierto acá, su próximo guardado tiene que
 * encontrar el conflicto y mostrar los cambios (E1-06), no escribir encima.
 */
export function cambiarFicha(
  session: Pick<SessionValue, 'conSesion' | 'casoAbierto' | 'setCasoAbierto'>, caso: Pick<CasoResumen, 'id' | 'version'>, cambios: CambiosDeFicha,
) {
  return enOrden(async () => {
    const abierto = session.casoAbierto?.id === caso.id ? session.casoAbierto : null
    const propia = abierto ? versionVigente(abierto.id, abierto.version) : 0
    const version = Math.max(caso.version, propia)
    const guardado = await session.conSesion(async (repo) => {
      try {
        const nuevo = await repo.casos.modificarFicha(caso.id, { ...cambios, version })
        if (version === propia) anotarVersion(caso.id, nuevo.version)
        return nuevo
      } catch (error) {
        if (!(error instanceof CasosError) || error.codigo !== 'CONFLICTO') throw error
        const vigente = await repo.casos.obtener(caso.id)
        return repo.casos.modificarFicha(caso.id, { ...cambios, version: vigente.version })
      }
    })
    if (abierto) {
      const { cliente, responsable, reservado, permisos } = guardado
      session.setCasoAbierto({ ...abierto, cliente, responsable: responsable.nombre, reservado, permisos })
    }
    return guardado
  })
}
