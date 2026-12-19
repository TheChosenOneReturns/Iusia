import { useId } from 'react'
import { PERSONAJES_DATA, type RolPersonaje } from './personajesData'

export type { RolPersonaje }

export type EstadoPersonaje = 'reposo' | 'calculando' | 'exito' | 'aviso' | 'busqueda' | 'conexion'

export type InsigniaPersonaje = 'folio' | 'tilde' | 'balanza' | 'reloj' | 'lupa' | 'enchufe'

const INSIGNIA_POR_ROL: Record<RolPersonaje, InsigniaPersonaje> = {
  letrado: 'folio',
  previsionalista: 'tilde',
  perito: 'balanza',
  consultante: 'reloj',
}

const PERLAS_D = Array.from({ length: 40 }, (_, i) => {
  const a = (i * 9 * Math.PI) / 180
  const cx = Math.round((120 + 108.5 * Math.cos(a)) * 10) / 10
  const cy = Math.round((120 + 108.5 * Math.sin(a)) * 10) / 10
  const x1 = Math.round((cx + 1.35) * 10) / 10
  const x2 = Math.round((cx - 1.35) * 10) / 10
  return `M${x1} ${cy}A1.35 1.35 0 1 0 ${x2} ${cy}A1.35 1.35 0 1 0 ${x1} ${cy}Z`
}).join('')

function InsigniaGlyph({ insignia }: { insignia: InsigniaPersonaje }) {
  switch (insignia) {
    case 'folio':
      return (
        <g className="pg-folio-cuerpo">
          <path d="M183 180h12l6 6v17a2 2 0 0 1-2 2h-16a2 2 0 0 1-2-2v-21a2 2 0 0 1 2-2Z" />
          <path d="M195 180v6h6" />
          <path className="pg-folio-lineas" d="M186 193h12M186 198h8" />
        </g>
      )
    case 'tilde':
      return (
        <path className="pg-tilde-trazo" d="M180 192.5l8 8 16.5-17" pathLength={100} />
      )
    case 'balanza':
      return (
        <g className="pg-balanza">
          <path d="M192 178v24M184 202h16" />
          <g className="pg-balanza-brazo">
            <path d="M179 184h26" />
            <path d="M180 184l-3.5 9h7Z" />
            <path d="M204 184l-3.5 9h7Z" />
            <path d="M175.5 193.5c1.5 3 7.5 3 9 0M199.5 193.5c1.5 3 7.5 3 9 0" />
          </g>
        </g>
      )
    case 'reloj':
      return (
        <g className="pg-reloj-cuerpo">
          <path d="M183 180h18M183 204h18" />
          <path d="M185 180c0 7 7 9 7 12 0 3-7 5-7 12M199 180c0 7-7 9-7 12 0 3 7 5 7 12" />
          <path className="pg-reloj-arena" d="M188.5 184.5h7l-3.5 4.5ZM187.5 201.5h9l-4.5-5Z" />
        </g>
      )
    case 'lupa':
      return (
        <g className="pg-lupa-cuerpo">
          <circle cx="189" cy="189" r="9.5" />
          <path className="pg-lupa-reflejo" d="M184.5 186.5a5.5 5.5 0 0 1 5-3.5" />
          <path d="M196 196l7 7" strokeWidth="2.8" />
        </g>
      )
    case 'enchufe':
      return (
        <g className="pg-enchufe">
          <path className="pg-enchufe-cuerpo" d="M178 206l5-5M182 195l5 5 6-6-5-5-6 6ZM191 186l4-4M195 190l4-4" />
          <path className="pg-enchufe-chispa" d="M197 177l1.5 3.5M204 184l3.5-1M202 194l3 2" />
        </g>
      )
  }
}

export interface PersonajeGrabadoProps {
  rol: RolPersonaje
  estado?: EstadoPersonaje
  insignia?: InsigniaPersonaje
  size?: number
  onInk?: boolean
  className?: string
  label?: string
}

/**
 * Retrato grabado de Iusia con animación en capas GPU: trazo caligráfico de billete,
 * giro de perlas, luz orbital, reflejo holográfico, inclinación serena e insignia de estado.
 */
export function PersonajeGrabado({
  rol,
  estado = 'reposo',
  insignia,
  size = 120,
  onInk = false,
  className = '',
  label,
}: PersonajeGrabadoProps) {
  const uid = useId().replace(/:/g, '')
  const capas = PERSONAJES_DATA[rol]
  const insigniaActiva = insignia ?? INSIGNIA_POR_ROL[rol]

  return (
    <svg
      className={`personaje-grabado is-rol-${rol} is-estado-${estado} ${onInk ? 'is-on-ink' : ''} ${className}`.trim()}
      data-rol={rol}
      data-estado={estado}
      data-insignia={insigniaActiva}
      width={size}
      height={size}
      viewBox="0 0 240 240"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <clipPath id={`${uid}-medallon`}>
          <circle cx="120" cy="120" r="104" />
        </clipPath>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.1" />
          <stop offset="68%" stopColor="currentColor" stopOpacity="0.04" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-brillo`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="30%" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.62" />
          <stop offset="70%" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse className="pg-sombra" cx="120" cy="235" rx="70" ry="6" fill="currentColor" />
      <circle className="pg-aura" cx="120" cy="120" r="118" fill={`url(#${uid}-aura)`} />
      <circle className="pg-onda pg-onda-1" cx="120" cy="120" r="113" />
      <circle className="pg-onda pg-onda-2" cx="120" cy="120" r="113" />

      <g className="pg-escena">
        <circle className="pg-aro-ext" cx="120" cy="120" r="113" pathLength={100} />
        <circle className="pg-aro-int" cx="120" cy="120" r="104" pathLength={100} />
        <g className="pg-perlas">
          <path className="pg-perlas-trazo" d={PERLAS_D} />
        </g>
        <circle className="pg-orbita-luz" cx="120" cy="120" r="113" pathLength={100} />

        <g clipPath={`url(#${uid}-medallon)`}>
          <path className="pg-fondo" d={capas.fondo} />
          <g className="pg-busto">
            <g className="pg-traje">
              <path className="pg-traje-rayado" d={capas.trajeRayado} />
              <path className="pg-traje-contorno" d={capas.trajeContorno} pathLength={100} />
            </g>
            <g className="pg-cabeza">
              <path className="pg-cabeza-rayado" d={capas.cabezaRayado} />
              <path className="pg-cabeza-contorno" d={capas.cabezaContorno} pathLength={100} />
              <path className="pg-pelo" d={capas.pelo} />
              {capas.anteojos && <path className="pg-anteojos" d={capas.anteojos} pathLength={100} />}
            </g>
          </g>
          <rect className="pg-brillo" x="-150" y="-20" width="96" height="280" transform="skewX(-20)" fill={`url(#${uid}-brillo)`} />
        </g>

        <g className="pg-destellos" fill="currentColor" stroke="none">
          <path className="pg-destello pg-destello-1" d="M24 27l1.8 5.2L31 34l-5.2 1.8L24 41l-1.8-5.2L17 34l5.2-1.8Z" />
          <path className="pg-destello pg-destello-2" d="M216 36l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5Z" />
          <path className="pg-destello pg-destello-3" d="M28 192l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6Z" />
        </g>

        <g className="pg-insignia">
          <circle className="pg-insignia-pulso" cx="192" cy="192" r="26" />
          <circle className="pg-insignia-fondo" cx="192" cy="192" r="26" />
          <circle className="pg-insignia-aro" cx="192" cy="192" r="26" pathLength={100} />
          <g className={`pg-insignia-icono is-icono-${insigniaActiva}`}>
            <InsigniaGlyph insignia={insigniaActiva} />
          </g>
        </g>
      </g>
    </svg>
  )
}
