import { ArrowRight } from 'lucide-react'
import type { components } from '../../api/schema'
import { datosRechazados, enfocarPrimerError, mensajeLegible } from '../../lib/erroresDelMotor'

/**
 * Los datos que el motor no aceptó, cada uno con su nombre, el motivo y cómo llegar al campo (E1-07). La pantalla
 * decide en `onCorregir` qué campos son suyos (devuelve `false` si no lo es), marca el error y, si hace falta, cambia
 * de paso. Nada de lo cargado se borra.
 */
export function DatosRechazados({ error, nombres, puedeCorregir, onCorregir }: {
  error?: components['schemas']['Error']
  /** Cómo se llama cada campo en esta pantalla, si no coincide con el nombre general. */
  nombres?: Record<string, string>
  /** Los campos que esta pantalla puede mostrar, por el comienzo de su ruta. */
  puedeCorregir: readonly string[]
  onCorregir: (campo: string, problema: string) => void
}) {
  const datos = datosRechazados(error, nombres)
  if (!error || datos.length === 0) return null
  const mensaje = mensajeLegible(error.mensaje)
  return (
    <ul className="rechazos">
      {datos.map(({ campo, nombre, problema }, index) => {
        const propio = puedeCorregir.some((raiz) => campo === raiz || campo.startsWith(`${raiz}.`))
        const repetido = problema === mensaje
        if (repetido && !propio) return null
        return (
          <li key={index}>
            {/* Un detalle que repite el mensaje no se lee dos veces. */}
            {!repetido && <span><strong>{nombre}</strong>: {problema}</span>}
            {propio && (
              <button type="button" className="rechazo-ir" onClick={(event) => {
                const form = event.currentTarget.closest('form')
                onCorregir(campo, problema)
                enfocarPrimerError(form)
              }}>
                Corregir «{nombre}» <ArrowRight aria-hidden="true" size={14} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
