import { useEffect, useState } from 'react'

/** La entrada de pantalla se muestra una vez por sesión; al volver, el estado ya está asentado. */
const yaEntraron = new Set<string>()

export function usePrimeraVez(clave?: string) {
  const [primera] = useState(() => Boolean(clave && !yaEntraron.has(clave)))
  useEffect(() => {
    if (clave) yaEntraron.add(clave)
  }, [clave])
  return primera
}
