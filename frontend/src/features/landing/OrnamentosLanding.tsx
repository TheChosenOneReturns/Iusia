import { useId, useRef, type CSSProperties } from 'react'
import fileteSvg from '../../assets/grabados/filete.svg?raw'
import { usePausado } from './vista'

/** El centro del dibujo, en las coordenadas del grabado (viewBox 480 × 36). */
const CENTRO_FILETE = 240
const RETRASO_FILETE = 450

const TRAZOS_FILETE = [...fileteSvg.matchAll(/<path\b[^>]*>/g)].flatMap(([etiqueta]) => {
  const d = etiqueta.match(/\sd="([^"]+)"/)?.[1] ?? ''
  const ancho = etiqueta.match(/\sstroke-width="([\d.]+)"/)?.[1] ?? '1'
  return d.split(/(?=M)/).filter(Boolean).map((tramo) => {
    const x = Number.parseFloat(tramo.slice(1))
    return {
      ancho,
      d: tramo,
      retraso: Math.round((Math.abs(x - CENTRO_FILETE) / CENTRO_FILETE) * RETRASO_FILETE),
    }
  })
})

function extraerTrazos(svgRaw: string) {
  return [...svgRaw.matchAll(/<path\b[^>]*>/g)].map(([etiqueta], indice, todos) => {
    const d = etiqueta.match(/\sd="([^"]+)"/)?.[1] ?? ''
    const ancho = etiqueta.match(/\sstroke-width="([\d.]+)"/)?.[1] ?? '1.2'
    // Dibuja del trazo más grueso al más fino para que la estructura aparezca antes que el achurado.
    const peso = Number.parseFloat(ancho)
    const orden = peso >= 2 ? 0 : peso >= 1.2 ? 1 : 2
    const retraso = Math.min(todos.length - 1, orden) * 140 + indice * 30
    return { ancho, d, retraso }
  })
}

/**
 * El filete calcográfico bajo el encabezado de una sección de la landing. Se dibuja desde el centro hacia afuera
 * únicamente cuando la sección entra en vista (`[data-impreso]`), respetando `prefers-reduced-motion`.
 */
export function FileteDeSeccion({ className = '', tono = 'papel' }: {
  className?: string
  tono?: 'papel' | 'noche'
}) {
  const gradiente = `landing-filete-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  return (
    <svg
      className={['landing-filete', `is-${tono}`, className].filter(Boolean).join(' ')}
      viewBox="0 0 480 36"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke={`url(#${gradiente})`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={gradiente} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="480" y2="0">
          <stop offset="0" className="landing-filete-borde" />
          <stop offset="0.5" className="landing-filete-centro" />
          <stop offset="1" className="landing-filete-borde" />
        </linearGradient>
      </defs>
      {TRAZOS_FILETE.map(({ ancho, d, retraso }, indice) => (
        <path
          key={indice}
          d={d}
          strokeWidth={ancho}
          pathLength={1}
          style={{ '--retraso': `${retraso}ms` } as CSSProperties}
        />
      ))}
    </svg>
  )
}

/**
 * Renderiza un grabado vectorial propio generado por `scripts/generar-landing.mjs` como SVG en línea para animarlo
 * con trazo a pluma (`modo="trazo"`) o revelado radial calcográfico (`modo="revelado"`).
 */
export function GrabadoTrazado({ svgRaw, viewBox, className = '', modo = 'trazo' }: {
  svgRaw: string
  viewBox: string
  className?: string
  modo?: 'trazo' | 'revelado'
}) {
  const trazos = extraerTrazos(svgRaw)
  return (
    <svg
      className={['landing-grabado', `is-${modo}`, className].filter(Boolean).join(' ')}
      viewBox={viewBox}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {trazos.map(({ ancho, d, retraso }, indice) => (
        <path
          key={indice}
          d={d}
          strokeWidth={ancho}
          pathLength={1}
          style={{ '--retraso': `${retraso}ms` } as CSSProperties}
        />
      ))}
    </svg>
  )
}

/** Cuatro esquineros calcográficos espejados para enmarcar pliegos y constancias de ejemplo. */
export function Esquineros({ className = '' }: { className?: string }) {
  return (
    <span className={['landing-esquineros', className].filter(Boolean).join(' ')} aria-hidden="true">
      <span className="landing-esquinero" data-esquina="tl" />
      <span className="landing-esquinero" data-esquina="tr" />
      <span className="landing-esquinero" data-esquina="bl" />
      <span className="landing-esquinero" data-esquina="br" />
    </span>
  )
}

/** Cinta guilloché continua para los cortes horizontales entre franjas de noche y papel. */
export function BandaEmision({ className = '', tono = 'papel' }: {
  className?: string
  tono?: 'papel' | 'hondo' | 'noche'
}) {
  const ref = useRef<HTMLDivElement>(null)
  const pausado = usePausado(ref)
  return (
    <div
      ref={ref}
      data-paused={pausado || undefined}
      className={['landing-banda-emision', `is-${tono}`, className].filter(Boolean).join(' ')}
      aria-hidden="true"
    />
  )
}
