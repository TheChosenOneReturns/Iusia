import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { components } from '../../api/schema'
import type { OtraPantalla } from '../../lib/corregir'
import { datosRechazados, enfocarPrimerError, mensajeLegible, nombreDelCampo } from '../../lib/erroresDelMotor'

/**
 * Los datos que el motor no aceptó, cada uno con su nombre, el motivo y cómo llegar al campo (E1-07). La pantalla
 * decide en `onCorregir` qué campos son suyos (devuelve `false` si no lo es), marca el error y, si hace falta, cambia
 * de paso. Nada de lo cargado se borra. Si el dato se carga en otra pantalla, `enOtraPantalla` dice cuál: el enlace lleva
 * ahí con el dato marcado (`useLlegaPorCorregir`).
 */
export function DatosRechazados({ error, nombres, puedeCorregir, onCorregir, enOtraPantalla }: {
  error?: components['schemas']['Error']
  /** Cómo se llama cada campo en esta pantalla, si no coincide con el nombre general. */
  nombres?: Record<string, string>
  /** Los campos que esta pantalla puede mostrar, por el comienzo de su ruta. */
  puedeCorregir: readonly string[]
  onCorregir: (campo: string, problema: string) => void
  enOtraPantalla?: (campo: string) => OtraPantalla | undefined
}) {
  const datos = datosRechazados(error, nombres)
  if (!error || datos.length === 0) return null
  const mensaje = mensajeLegible(error.mensaje)
  return (
    <ul className="rechazos">
      {datos.map(({ campo, nombre: suNombre, problema }, index) => {
        const propio = puedeCorregir.some((raiz) => campo === raiz || campo.startsWith(`${raiz}.`))
        const destino = propio ? undefined : enOtraPantalla?.(campo)
        // Con el nombre y el orden que tiene en la pantalla donde se corrige.
        const nombre = destino ? nombreDelCampo(destino.campo, nombres) : suNombre
        const repetido = problema === mensaje
        if (repetido && !propio && !destino) return null
        return (
          <li key={index}>
            {/* Un detalle que repite el mensaje no se lee dos veces. */}
            {!repetido && <span><strong>{nombre}</strong>: {problema}</span>}
            {propio && (
              <button type="button" className="boton-chico" onClick={(event) => {
                const form = event.currentTarget.closest('form')
                onCorregir(campo, problema)
                enfocarPrimerError(form)
              }}>
                Corregir «{nombre}» <ArrowRight aria-hidden="true" size={14} />
              </button>
            )}
            {destino && (
              <Link to={destino.to} state={{ corregir: { campo: destino.campo, problema } }} className="boton-chico">
                Corregir «{nombre}» {destino.lugar} <ArrowRight aria-hidden="true" size={14} />
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
