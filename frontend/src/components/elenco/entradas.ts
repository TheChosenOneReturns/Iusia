import { useEffect, useState } from 'react'

/** La entrada del elenco (arco, subida, saludo) se ve una vez por sesión; al volver, el personaje ya está ahí. */
const yaEntraron = new Set<string>()

export function usePrimeraVez(clave?: string) {
  const [primera] = useState(() => Boolean(clave && !yaEntraron.has(clave)))
  useEffect(() => {
    if (clave) yaEntraron.add(clave)
  }, [clave])
  return primera
}

/** Solo para la galería de desarrollo: vuelve a mostrar las entradas. */
export function reiniciarEntradas() {
  yaEntraron.clear()
}
