import { useId } from 'react'
import { NombreIusia } from './NombreIusia'

/**
 * La marca de Iusia (DESIGN.md §3.2). *Ius* es «el derecho» en latín: la «I» inicial está dibujada como una columna
 * —ábaco, fuste estriado y basa—, el pilar del derecho, dentro del sello morado. Un solo color, sin espectro.
 *
 * - `animar`: la columna se levanta pieza por pieza y el sello se imprime (momento E, al llegar al acceso).
 * - Al pasar el mouse por un enlace que la contiene (`.marca-enlace`), un brillo cruza el sello.
 */
export function Marca({ tamano = 40, animar = false, className }: {
  tamano?: number
  animar?: boolean
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={['marca', className].filter(Boolean).join(' ')} data-animar={animar || undefined}
      viewBox="0 0 64 64" width={tamano} height={tamano} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}-sello`}><rect x="2" y="2" width="60" height="60" rx="16" /></clipPath>
        <linearGradient id={`${id}-brillo`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect className="marca-onda" x="2" y="2" width="60" height="60" rx="16" />
      <rect className="marca-sello" x="2" y="2" width="60" height="60" rx="16" />
      <rect className="marca-filete" x="5.5" y="5.5" width="53" height="53" rx="12.5" />
      <g className="marca-columna">
        <rect className="marca-plinto" x="16" y="47" width="32" height="4.5" rx="1.2" />
        <path className="marca-basa" d="M21 42.6h22l2 4.4H19z" />
        <rect className="marca-fuste" x="23" y="21.4" width="18" height="21.4" />
        <path className="marca-equino" d="M19.5 17.6h25l-3 3.8h-19z" />
        <rect className="marca-abaco" x="16" y="12.5" width="32" height="5.1" rx="1.2" />
      </g>
      <g className="marca-estrias">
        <path pathLength={1} d="M27.6 24.2v15.8" />
        <path pathLength={1} d="M32 24.2v15.8" />
        <path pathLength={1} d="M36.4 24.2v15.8" />
      </g>
      <g clipPath={`url(#${id}-sello)`}>
        <rect className="marca-brillo" x="-40" y="-10" width="28" height="84" fill={`url(#${id}-brillo)`} />
      </g>
    </svg>
  )
}

/** Marca y nombre juntos. El nombre va en la display de la casa; la etimología, solo donde hay lugar. */
export function MarcaConNombre({ tamano = 40, animar = false, etimologia = false, className }: {
  tamano?: number
  animar?: boolean
  etimologia?: boolean
  className?: string
}) {
  return (
    <span className={['marca-con-nombre', className].filter(Boolean).join(' ')} data-animar={animar || undefined}>
      <Marca tamano={tamano} animar={animar} />
      <span className="marca-textos">
        <NombreIusia className="marca-nombre" />
        {etimologia && <span className="marca-etimologia"><i lang="la">ius</i>: el derecho</span>}
      </span>
    </span>
  )
}
