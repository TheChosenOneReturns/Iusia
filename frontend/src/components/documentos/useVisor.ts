import { useEffect, useRef, useState } from 'react'
import type { DocumentLine, PaginaDelDocumento } from '../../lib/documentos/tipos'
import type { LugarEnElDocumento } from './VisorDeDocumento'

interface Dato {
  id: string
  titulo: string
  page: number
  lineas: readonly number[]
}

/** Qué página del original se está viendo y por qué dato. Al cerrarlo, el foco vuelve adonde estaba. */
export function useVisor({ lineas, paginas }: { lineas: readonly DocumentLine[]; paginas: readonly PaginaDelDocumento[] }, abierto = false) {
  const [visor, setVisor] = useState<{ pagina: number; id?: string; lugar?: LugarEnElDocumento } | undefined>(
    abierto && paginas.length > 0 ? { pagina: 1 } : undefined,
  )
  const origen = useRef<HTMLElement | null>(null)

  const abrir = (siguiente: { pagina: number; id?: string; lugar?: LugarEnElDocumento }) => {
    if (!visor) origen.current = document.activeElement as HTMLElement | null
    setVisor(siguiente)
  }
  const lugarDe = ({ id, titulo, page, lineas: indices }: Dato) => ({
    pagina: page, id, lugar: { titulo, renglones: indices.flatMap((i) => lineas[i] ?? []) },
  })

  // En el teléfono los datos están ocultos mientras se ve el original: el foco vuelve cuando ya se muestran.
  useEffect(() => {
    if (visor) return
    origen.current?.focus()
    origen.current = null
  }, [visor])

  return {
    visor,
    /** Para cada dato con su página: abre el original ahí y resalta sus renglones. */
    verDato: (dato: Dato) => (paginas[dato.page - 1] ? () => {
      origen.current = document.activeElement as HTMLElement | null
      setVisor(lugarDe(dato))
    } : undefined),
    /** Con el original ya abierto, lo lleva al dato sin mover el foco. */
    seguir: (dato: Dato) => {
      if (visor && visor.id !== dato.id && paginas[dato.page - 1]) setVisor(lugarDe(dato))
    },
    irA: (pagina: number) => setVisor((actual) => actual && { ...actual, pagina }),
    alternar: () => (visor ? setVisor(undefined) : abrir({ pagina: 1 })),
    cerrar: () => setVisor(undefined),
  }
}
