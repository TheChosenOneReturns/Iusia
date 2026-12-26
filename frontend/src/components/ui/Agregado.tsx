import { Plus, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

/**
 * Un dato que no todos los casos tienen (DESIGN.md §21.1bu): una ficha con su valor de hoy y un «+». Al tocarla se abre y toma
 * todo el renglón; las demás se acomodan. Se abre sola si ya tiene un valor o un error, y quien la abre la deja abierta.
 */
export function Agregado({ titulo, valor, icono: Icono, abierta = false, className = '', children }: {
  titulo: string
  /** Qué vale hoy, o para qué sirve si está vacío. */
  valor: ReactNode
  icono?: LucideIcon
  abierta?: boolean
  className?: string
  children: ReactNode
}) {
  const [abiertaAMano, setAbiertaAMano] = useState(abierta)
  return (
    <details className={`campo-opcional ${className}`.trim()} open={abierta || abiertaAMano} onToggle={(event) => setAbiertaAMano(event.currentTarget.open)}>
      <summary className="campo-opcional-resumen">
        {Icono && <span className="campo-opcional-icono" aria-hidden="true"><Icono size={18} strokeWidth={1.75} /></span>}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-semibold text-slate-900">{titulo}</span>
          <span className="campo-opcional-valor">{valor}</span>
        </span>
        <span className="campo-opcional-mas" aria-hidden="true"><Plus size={16} strokeWidth={2} /></span>
      </summary>
      <div className="campo-opcional-cuerpo">{children}</div>
    </details>
  )
}

/** Las fichas opcionales de un formulario, una al lado de la otra. */
export function Agregados({ rotulo = 'Solo si corresponde', children }: { rotulo?: string; children: ReactNode }) {
  return (
    <div className="agregados-grupo" role="group" aria-label={rotulo}>
      <span className="agregados-rotulo" aria-hidden="true">{rotulo}</span>
      <div className="agregados">{children}</div>
    </div>
  )
}
