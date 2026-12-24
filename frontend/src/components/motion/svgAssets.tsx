import '../../styles/dibujos.css'
import { useEffect, useId, type AnimationEvent, type TransitionEvent } from 'react'
// Con `?url`, Vite y Astro (el sitio público) dan la dirección como texto; sin sufijo, Astro da un objeto.
import roseta from '../../assets/guilloche/roseta.svg?url'
import type { SvgAssetProps } from './AnimatedAsset'

const sheets = [
  { index: 0, accent: '#7c5cff' },
  { index: 1, accent: '#0d9488' },
  { index: 2, accent: '#3b82f6' },
  { index: 3, accent: '#f59e0b' },
] as const

/** Con movimiento reducido no hay transición que termine: el estado final ya está. */
function useSettleWhenReduced(reduced: boolean, state: string, onSettled?: () => void) {
  useEffect(() => {
    if (reduced) onSettled?.()
  }, [reduced, state, onSettled])
}

/**
 * Momento A · Expediente vivo (DESIGN.md §9.7 y §10.5). Un legajo que suma una hoja por paso completo; la hoja
 * actual se marca si tiene error, y al calcular las hojas se alinean y la tapa sube. Mismas entradas que
 * `expediente.riv`: `hojas` (0 a 4), `error` y el estado `cerrado`.
 */
export function ExpedienteSvg({ state, inputs, reduced, onSettled }: SvgAssetProps) {
  const uid = useId().replace(/:/g, '')
  const count = Math.max(0, Math.min(4, Number(inputs.hojas ?? 0)))
  const closed = state === 'cerrado'
  const error = Boolean(inputs.error)
  useSettleWhenReduced(reduced, state, onSettled)

  const settle = (event: TransitionEvent<SVGGElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'transform') onSettled?.()
  }

  return (
    <svg className="asset-svg asset-expediente" viewBox="0 0 180 132" width="124" height="91" fill="none"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false"
      data-cerrado={closed || undefined}>
      <defs>
        <radialGradient id={`exp-aura-${uid}`} cx="50%" cy="54%" r="52%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
          <stop offset="66%" stopColor="currentColor" stopOpacity="0.07" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`exp-fondo-${uid}`} x1="22" y1="30" x2="158" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.07" />
        </linearGradient>
        <linearGradient id={`exp-tapa-${uid}`} x1="18" y1="58" x2="162" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.34" />
          <stop offset="55%" stopColor="currentColor" stopOpacity="0.2" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`exp-borde-${uid}`} x1="17" y1="61" x2="161" y2="61" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id={`exp-shimmer-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`exp-tapa-clip-${uid}`}>
          <path d="M17 61h144a5 5 0 0 1 5 5v42a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7V66a5 5 0 0 1 2-5Z" />
        </clipPath>
      </defs>

      <circle className="exp-aura" cx="90" cy="69" r="62" fill={`url(#exp-aura-${uid})`} stroke="none" />
      <ellipse className="exp-sombra" cx="90" cy="122" rx="60" ry="5" stroke="none" />

      <g className="exp-cuerpo">
        {/* Tapa posterior con pestaña de índice */}
        <path className="exp-fondo" fill={`url(#exp-fondo-${uid})`}
          d="M23 32h38a7 7 0 0 1 5.6 2.8l5 6.8h83.4a6.5 6.5 0 0 1 6.5 6.5v60a6.5 6.5 0 0 1-6.5 6.5H23a6.5 6.5 0 0 1-6.5-6.5V38.5A6.5 6.5 0 0 1 23 32Z" />
        <path className="exp-pestana-trazo" d="M28 38h28" strokeWidth="1.4" opacity="0.72" />
        <path d="M22 49h136v60H22Z" stroke="none" fill="currentColor" opacity="0.06" />

        {/* Hoja guía base: visible desde el inicio para dar profundidad */}
        <g className="exp-guia">
          <rect x="40" y="42" width="100" height="44" rx="5" strokeWidth="1.2" />
          <path d="M52 52h38M52 59h64M52 66h48" strokeWidth="1.15" />
        </g>

        {/* Hojas que se suman en abanico por cada etapa completa */}
        {sheets.map(({ index, accent }) => {
          const x = 35 + index * 6.5
          const y = 14 + index * 3.5
          return (
            <g key={index} className="exp-hoja" data-index={index} data-visible={index < count || undefined}
              data-error={error && index === count - 1 ? '' : undefined}>
              <rect className="exp-papel" x={x} y={y} width="84" height="62" rx="5" />
              <path className="exp-hoja-esquina" d={`M${x + 68} ${y}v11a2.5 2.5 0 0 0 2.5 2.5H${x + 84}`} strokeWidth="1.1" opacity="0.52" />
              <rect x={x + 10} y={y + 9} width="26" height="4.5" rx="2.25" stroke="none" fill={accent} opacity="0.78" />
              <path d={`M${x + 10} ${y + 22}h50M${x + 10} ${y + 31}h60M${x + 10} ${y + 40}h38`} strokeWidth="1.25" opacity="0.72" />
            </g>
          )
        })}

        {/* Frente esculpido con barrido especular y emblema Iusia */}
        <g className="exp-frente" onTransitionEnd={settle}>
          <path className="exp-tapa" fill={`url(#exp-tapa-${uid})`}
            d="M17 61h144a5 5 0 0 1 5 5v42a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7V66a5 5 0 0 1 5-5Z" />
          <g clipPath={`url(#exp-tapa-clip-${uid})`}>
            <rect className="exp-brillo" x="-45" y="54" width="36" height="72" rx="4" stroke="none" fill={`url(#exp-shimmer-${uid})`} />
          </g>
          <path className="exp-borde-brillo" d="M21 62h136" stroke={`url(#exp-borde-${uid})`} strokeWidth="1.5" />
          <g className="exp-sello-mini" transform="translate(90 88)">
            <circle className="exp-anillo" cx="0" cy="0" r="15.5" strokeWidth="1.1" strokeDasharray="3.2 3.2" opacity="0.58" />
            <circle cx="0" cy="0" r="12.5" strokeWidth="1.2" opacity="0.72" />
            <path d="M-7 6H7M-5 3.5H5M-3.5-3.5V3.5M0-3.5V3.5M3.5-3.5V3.5M-5.5-4.5H5.5M-7-6.5H7" strokeWidth="1.15" />
          </g>
        </g>
      </g>

      {/* Destellos en cuatro puntas */}
      <g className="exp-destellos" stroke="none" fill="currentColor">
        <path className="exp-destello" d="M161 19l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3Z" />
        <circle className="exp-destello is-secundario" cx="169" cy="36" r="1.7" />
        <circle className="exp-destello is-terciario" cx="19" cy="24" r="1.4" />
      </g>
    </svg>
  )
}

/**
 * Momento B · Sello de la versión (DESIGN.md §9.7). Roseta de guilloché con un anillo de texto que viene de la API
 * («Datos de 12/2026»). No lleva montos. Se imprime al final de la coreografía del veredicto.
 */
export function SelloSvg({ state, text = '', reduced, onSettled }: SvgAssetProps) {
  const ringId = useId()
  useSettleWhenReduced(reduced, state, onSettled)
  const ring = `${text.toUpperCase()} · IUSIA · ${text.toUpperCase()} · IUSIA ·`

  const settle = (event: AnimationEvent<SVGSVGElement>) => {
    if (event.target === event.currentTarget) onSettled?.()
  }

  return (
    <svg className="asset-svg asset-sello" viewBox="0 0 120 120" width="88" height="88" fill="none" focusable="false"
      data-impreso={state === 'impreso' || undefined} onAnimationEnd={settle}>
      <defs>
        <path id={ringId} d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0" />
        {/* El guilloché tiene trazos negros: la máscara usa el alfa, no la luminancia. */}
        <mask id={`${ringId}-roseta`} style={{ maskType: 'alpha' }}>
          <image href={roseta} x="18" y="18" width="84" height="84" />
        </mask>
      </defs>
      <circle className="sello-borde" cx="60" cy="60" r="56" />
      <circle className="sello-borde" cx="60" cy="60" r="34" />
      <rect className="sello-roseta" x="18" y="18" width="84" height="84" mask={`url(#${ringId}-roseta)`} />
      <text className="sello-texto">
        <textPath href={`#${ringId}`} startOffset="0" textLength="272" lengthAdjust="spacing">{ring}</textPath>
      </text>
    </svg>
  )
}

/**
 * Momento F · Guardado (DESIGN.md §9.7). La nube pasa a un check trazado y, a los 1,5 s, vuelve (el que llama
 * cambia el estado). Mismos estados que `guardado.riv`: `nube` y `check`.
 */
export function GuardadoSvg({ state, reduced, onSettled }: SvgAssetProps) {
  useSettleWhenReduced(reduced, state, onSettled)
  const check = state === 'check'
  return (
    <svg className="asset-svg asset-guardado" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" focusable="false" data-check={check || undefined}>
      <path className="guardado-nube" d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
      <path className="guardado-check" pathLength={1} d="m5 12.5 4.5 4.5L19 7.5"
        onAnimationEnd={(event) => { if (event.target === event.currentTarget) onSettled?.() }} />
    </svg>
  )
}
