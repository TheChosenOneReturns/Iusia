import '../../styles/fichero.css'
import { useId, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface Vista {
  id: string
  nombre: ReactNode
  icono?: LucideIcon
  contenido: ReactNode
  /** Si en papel alcanza con la otra vista, que tiene los mismos datos. */
  soloPantalla?: boolean
}

/** Lo mismo mirado de otra manera, en el mismo lugar (§21.1bu): el gráfico o su tabla. En papel van las dos, salvo la que diga `soloPantalla`. */
export function Vistas({ rotulo, vistas, elegida: deAfuera, onElegir, className = '' }: {
  rotulo: string
  vistas: readonly Vista[]
  /** Si la elige también otra parte de la pantalla, por ejemplo un gráfico. */
  elegida?: string
  onElegir?: (id: string) => void
  className?: string
}) {
  const id = useId()
  const [propia, setPropia] = useState(vistas[0]?.id)
  const pedida = deAfuera ?? propia
  const elegida = vistas.some((vista) => vista.id === pedida) ? pedida : vistas[0]?.id
  if (vistas.length === 1) return <>{vistas[0].contenido}</>
  const elegir = (clave: string) => { setPropia(clave); onElegir?.(clave) }
  return (
    <div className={`vistas ${className}`.trim()}>
      <div role="group" aria-label={rotulo} className="vistas-botones no-print">
        {vistas.map(({ id: clave, nombre, icono: Icono }) => (
          <button key={clave} type="button" aria-pressed={clave === elegida} aria-controls={`${id}-${clave}`} onClick={() => elegir(clave)}>
            {Icono && <Icono aria-hidden="true" size={15} strokeWidth={1.9} />} {nombre}
          </button>
        ))}
      </div>
      {vistas.map(({ id: clave, contenido, soloPantalla }) => (
        <div key={clave} id={`${id}-${clave}`} className={`vistas-hoja${soloPantalla ? ' no-print' : ''}`} data-cerrada={clave !== elegida || undefined} inert={clave !== elegida}>{contenido}</div>
      ))}
    </div>
  )
}
