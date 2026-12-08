import { useId, type CSSProperties } from 'react'
import fileteSvg from '../../assets/grabados/filete.svg?raw'

/** El centro del dibujo, en las coordenadas del grabado (viewBox 480 × 36). */
const CENTRO = 240
/** Lo que tarda en empezar el trazo de los extremos: el filete se dibuja del centro hacia afuera. */
const RETRASO_EXTREMOS = 450

/**
 * Cada trazo del grabado por separado. El archivo trae dos `<path>` (líneas finas y gruesas) con todos los tramos
 * seguidos; separados, cada uno se dibuja desde su propio comienzo y a la vez que los demás.
 */
const trazos = [...fileteSvg.matchAll(/<path\b[^>]*>/g)].flatMap(([etiqueta]) => {
  const d = etiqueta.match(/\sd="([^"]+)"/)?.[1] ?? ''
  const ancho = etiqueta.match(/\sstroke-width="([\d.]+)"/)?.[1] ?? '1'
  return d.split(/(?=M)/).filter(Boolean).map((tramo) => {
    const x = Number.parseFloat(tramo.slice(1))
    return { ancho, d: tramo, retraso: Math.round((Math.abs(x - CENTRO) / CENTRO) * RETRASO_EXTREMOS) }
  })
})

/**
 * El filete grabado bajo el título de cada pantalla (DESIGN.md §3.3.4): una roseta con volutas y líneas que se
 * afinan. Al entrar, cada trazo se dibuja como con pluma, del centro hacia los extremos. Solo decoración.
 */
export function Filete({ className = '' }: { className?: string }) {
  const gradiente = `filete-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  return (
    <svg className={`filete ${className}`.trim()} viewBox="0 0 480 36" aria-hidden="true" focusable="false"
      fill="none" stroke={`url(#${gradiente})`} strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={gradiente} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="480" y2="0">
          <stop offset="0" className="filete-borde" />
          <stop offset="0.5" className="filete-centro" />
          <stop offset="1" className="filete-borde" />
        </linearGradient>
      </defs>
      {trazos.map(({ ancho, d, retraso }, indice) => (
        <path key={indice} d={d} strokeWidth={ancho} pathLength={1} style={{ '--retraso': `${retraso}ms` } as CSSProperties} />
      ))}
    </svg>
  )
}
