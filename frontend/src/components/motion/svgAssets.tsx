import { useEffect, useId, type AnimationEvent, type TransitionEvent } from 'react'
// Con `?url`, Vite y Astro (el sitio público) dan la dirección como texto; sin sufijo, Astro da un objeto.
import roseta from '../../assets/guilloche/roseta.svg?url'
import type { SvgAssetProps } from './AnimatedAsset'

const sheets = [0, 1, 2, 3]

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
    <svg className="asset-svg asset-expediente" viewBox="0 0 160 120" width="104" height="78" fill="none"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false"
      data-cerrado={closed || undefined}>
      <defs>
        <radialGradient id={`exp-aura-${uid}`} cx="50%" cy="54%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="68%" stopColor="currentColor" stopOpacity="0.06" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`exp-fondo-${uid}`} x1="20" y1="30" x2="140" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.2" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={`exp-tapa-${uid}`} x1="16" y1="54" x2="144" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`exp-borde-${uid}`} x1="15" y1="56" x2="143" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.1" />
          <stop offset="48%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.14" />
        </linearGradient>
      </defs>

      <circle className="exp-aura" cx="80" cy="64" r="56" fill={`url(#exp-aura-${uid})`} stroke="none" />
      <ellipse className="exp-sombra" cx="80" cy="112" rx="52" ry="4.5" stroke="none" />

      <g className="exp-cuerpo">
        {/* Tapa posterior con pestaña de índice */}
        <path className="exp-fondo" fill={`url(#exp-fondo-${uid})`}
          d="M21 31h34a6 6 0 0 1 5 2.6l4.5 6.4h73.5a6 6 0 0 1 6 6v53a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6V37a6 6 0 0 1 6-6Z" />
        <path className="exp-pestana-trazo" d="M25 36h25" strokeWidth="1.2" opacity="0.65" />

        {/* Hoja guía base: visible incluso en el paso 0 para dar profundidad */}
        <g className="exp-guia">
          <rect x="38" y="42" width="84" height="36" rx="4" strokeWidth="1.15" />
          <path d="M48 50h34M48 56h54M48 62h42" strokeWidth="1.05" />
        </g>

        {/* Hojas que se suman por cada etapa completa */}
        {sheets.map((index) => {
          const x = 34 + index * 6
          const y = 16 + index * 3
          return (
            <g key={index} className="exp-hoja" data-index={index} data-visible={index < count || undefined}
              data-error={error && index === count - 1 ? '' : undefined}>
              <rect className="exp-papel" x={x} y={y} width="72" height="54" rx="4" />
              <path className="exp-hoja-esquina" d={`M${x + 58} ${y}v10a2 2 0 0 0 2 2h12`} strokeWidth="1.05" opacity="0.5" />
              <rect x={x + 9} y={y + 8} width="22" height="4" rx="2" stroke="none" fill="currentColor" opacity="0.45" />
              <path d={`M${x + 9} ${y + 19}h44M${x + 9} ${y + 27}h52M${x + 9} ${y + 35}h32`} strokeWidth="1.15" opacity="0.72" />
            </g>
          )
        })}

        {/* Frente esculpido con brillo superior y emblema clásico de Iusia */}
        <g className="exp-frente" onTransitionEnd={settle}>
          <path className="exp-tapa" fill={`url(#exp-tapa-${uid})`}
            d="M15 58h128a4 4 0 0 1 4 4v37a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V62a4 4 0 0 1 4-4Z" />
          <path className="exp-borde-brillo" d="M18 59h122" stroke={`url(#exp-borde-${uid})`} strokeWidth="1.4" />
          <g className="exp-sello-mini" transform="translate(80 82)">
            <circle cx="0" cy="0" r="13" strokeWidth="1.15" opacity="0.65" />
            <path d="M-7 6H7M-5 3.5H5M-3.5-3.5V3.5M0-3.5V3.5M3.5-3.5V3.5M-5.5-4.5H5.5M-7-6.5H7" strokeWidth="1.1" />
          </g>
        </g>
      </g>

      {/* Destellos sutiles junto a la carpeta */}
      <g className="exp-destellos" stroke="none" fill="currentColor">
        <circle className="exp-destello" cx="144" cy="24" r="2" />
        <circle className="exp-destello is-secundario" cx="151" cy="34" r="1.3" />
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
