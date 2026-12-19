import { useId } from 'react'

export type EscudoDerechoEstado =
  | 'preparando'
  | 'evaluando'
  | 'cumple'
  | 'solo_alternativa'
  | 'sin_derecho'

export interface EscudoDerechoSvgProps {
  estado: EscudoDerechoEstado
  datosListos?: boolean
  serviciosCargados?: boolean
  variant?: 'carga' | 'veredicto'
  className?: string
}

const outerShield = 'M80 20c14 8 29 10 42 9v38c0 28-17 48-42 60-25-12-42-32-42-60V29c13 1 28-1 42-9Z'
const innerShield = 'M80 26c12 6.6 25 8.4 36 7.8v33.4c0 24.4-14.5 41.6-36 52.2-21.5-10.6-36-27.8-36-52.2V33.8c11 .6 24-1.2 36-7.8Z'
const finialCrest = 'M74 13h12M80 9v9'
const leftLaurel = 'M36 93c-5-8-7-17-6-26M36 93c8 10 20 18 35 23M31 75l-5-3M30 83l-5-1M35 91l-5 1M42 99l-4 3M51 106l-3 4'
const rightLaurel = 'M124 93c5-8 7-17 6-26M124 93c-8 10-20 18-35 23M129 75l5-3M130 83l5-1M125 91l5 1M118 99l4 3M109 106l3 4'
const medallionOuter = 'M59 68a21 21 0 1 0 42 0a21 21 0 1 0-42 0'

/**
 * Emblema SVG animado exclusivo de «Derecho a jubilarse». Usa `pathLength={100}` para que los trazos se dibujen en
 * secuencia progresiva tanto en el bucle suave de carga como al revelarse el veredicto (`cumple`, `solo_alternativa`,
 * `sin_derecho`), sobre un trazo guía tenue y con respeto estricto a `prefers-reduced-motion` y modo liviano.
 */
export function EscudoDerechoSvg({
  estado,
  datosListos = false,
  serviciosCargados = false,
  variant = 'carga',
  className = '',
}: EscudoDerechoSvgProps) {
  const uid = useId().replace(/:/g, '')
  const width = variant === 'veredicto' ? 128 : 94
  const height = variant === 'veredicto' ? 116 : 85
  const showSparkles = estado === 'cumple' || (variant === 'carga' && datosListos && serviciosCargados)

  return (
    <svg
      className={`derecho-svg is-${estado} is-${variant} ${className}`.trim()}
      viewBox="0 0 160 144"
      width={width}
      height={height}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-estado={estado}
      data-variant={variant}
    >
      <defs>
        <radialGradient id={`der-aura-${uid}`} cx="50%" cy="48%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
          <stop offset="65%" stopColor="currentColor" stopOpacity="0.07" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`der-cuerpo-${uid}`} x1="40" y1="20" x2="120" y2="126" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
          <stop offset="55%" stopColor="currentColor" stopOpacity="0.12" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={`der-brillo-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`der-escudo-clip-${uid}`}>
          <path d={outerShield} />
        </clipPath>
      </defs>

      <circle className="derecho-svg-aura" cx="80" cy="70" r="58" fill={`url(#der-aura-${uid})`} stroke="none" />
      {variant === 'carga' && (
        <ellipse className="derecho-svg-sombra" cx="80" cy="134" rx="40" ry="4" fill="currentColor" stroke="none" />
      )}

      {/* Aro exterior de guilloché y arcos de avance (pathLength=100) */}
      <g className="derecho-svg-anillo-grupo">
        <circle className="derecho-svg-anillo" cx="80" cy="70" r="52" strokeWidth="1" strokeDasharray="2.8 3.6" opacity="0.48" />
        {variant === 'carga' && (
          <>
            <path
              className="derecho-svg-progreso"
              data-activo={datosListos || undefined}
              d="M78 14a56 56 0 0 0-54 56 56 56 0 0 0 54 56"
              pathLength={100}
              strokeWidth="2"
            />
            <path
              className="derecho-svg-progreso"
              data-activo={serviciosCargados || undefined}
              d="M82 14a56 56 0 0 1 54 56 56 56 0 0 1-54 56"
              pathLength={100}
              strokeWidth="2"
            />
          </>
        )}
        {estado === 'evaluando' && (
          <circle
            className="derecho-svg-pulso"
            cx="80"
            cy="70"
            r="56"
            strokeWidth="2"
            strokeDasharray="28 320"
            opacity="0.92"
          />
        )}
      </g>

      <g className="derecho-svg-cuerpo">
        {/* Plano base tenue para sostener el dibujo entre ciclos */}
        <path className="derecho-svg-base" d={`${outerShield} ${leftLaurel} ${rightLaurel}`} strokeWidth="0.9" />
        <path fill={`url(#der-cuerpo-${uid})`} stroke="none" d={outerShield} />

        {/* Trazos progresivos 1–4: escudo exterior, borde + cimera, laureles gemelos y medallón */}
        <path className="derecho-trazo derecho-trazo-1" pathLength={100} strokeWidth="1.8" d={outerShield} />
        <path className="derecho-trazo derecho-trazo-2" pathLength={100} strokeWidth="1.15" d={`${innerShield} ${finialCrest}`} opacity="0.72" />
        <path className="derecho-trazo derecho-trazo-3" pathLength={100} strokeWidth="1.25" d={`${leftLaurel} ${rightLaurel}`} opacity="0.78" />

        <g clipPath={`url(#der-escudo-clip-${uid})`}>
          <rect
            className="derecho-svg-brillo"
            x="-42"
            y="14"
            width="28"
            height="120"
            rx="4"
            stroke="none"
            fill={`url(#der-brillo-${uid})`}
          />
        </g>

        <path className="derecho-trazo derecho-trazo-4" pathLength={100} strokeWidth="1.2" d={medallionOuter} opacity="0.68" />
        <circle cx="80" cy="68" r="17" strokeWidth="0.9" strokeDasharray="2 2.4" opacity="0.46" />

        {/* Trazo progresivo 5: símbolo central según estado */}
        {(estado === 'preparando' || estado === 'evaluando') && (
          <path
            className="derecho-trazo derecho-trazo-5 derecho-svg-simbolo is-balanza"
            pathLength={100}
            strokeWidth="1.45"
            d="M80 55v24M71 79h18M68 61h24M68 61l-4 9h8l-4-9ZM92 61l-4 9h8l-4-9Z"
          />
        )}

        {estado === 'cumple' && (
          <path
            className="derecho-trazo derecho-trazo-5 derecho-svg-simbolo derecho-svg-check"
            pathLength={100}
            strokeWidth="2.8"
            d="M69 68.5 76.5 76 92 60"
          />
        )}

        {estado === 'solo_alternativa' && (
          <path
            className="derecho-trazo derecho-trazo-5 derecho-svg-simbolo derecho-svg-ruta"
            pathLength={100}
            strokeWidth="1.85"
            d="M80 80V66c0-5 5-8 11-8M80 68c-2-4-5-6-10-6M87 54l4 4-4 4"
          />
        )}

        {estado === 'sin_derecho' && (
          <path
            className="derecho-trazo derecho-trazo-5 derecho-svg-simbolo derecho-svg-pendiente"
            pathLength={100}
            strokeWidth="1.6"
            d="M72 57h16M72 79h16M74 57c0 6 6 9 6 11s-6 5-6 11M86 57c0 6-6 9-6 11s6 5 6 11"
          />
        )}
      </g>

      <g className="derecho-svg-destellos" data-visible={showSparkles || undefined} stroke="none" fill="currentColor">
        <path className="derecho-svg-destello" d="M138 22l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3Z" />
        <circle className="derecho-svg-destello is-secundario" cx="145" cy="40" r="1.6" />
        <circle className="derecho-svg-destello is-terciario" cx="22" cy="30" r="1.5" />
      </g>
    </svg>
  )
}
