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
  const count = Math.max(0, Math.min(4, Number(inputs.hojas ?? 0)))
  const closed = state === 'cerrado'
  const error = Boolean(inputs.error)
  useSettleWhenReduced(reduced, state, onSettled)

  const settle = (event: TransitionEvent<SVGGElement>) => {
    if (event.target === event.currentTarget && event.propertyName === 'transform') onSettled?.()
  }

  return (
    <svg className="asset-svg asset-expediente" viewBox="0 0 160 120" width="96" height="72" fill="none"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false"
      data-cerrado={closed || undefined}>
      <path className="exp-fondo" d="M20 34h40l8 9h70a5 5 0 0 1 5 5v54a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5V39a5 5 0 0 1 5-5Z" />
      {sheets.map((index) => (
        <g key={index} className="exp-hoja" data-index={index} data-visible={index < count || undefined}
          data-error={error && index === count - 1 ? '' : undefined}>
          <rect className="exp-papel" x={34 + index * 6} y={16 + index * 3} width="70" height="52" rx="3" />
          <path d={`M${44 + index * 6} ${30 + index * 3}h40M${44 + index * 6} ${38 + index * 3}h48M${44 + index * 6} ${46 + index * 3}h28`} />
        </g>
      ))}
      <g className="exp-frente" onTransitionEnd={settle}>
        <path className="exp-tapa" d="M15 62h128v40a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5Z" />
        <path d="M68 80h22" />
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
