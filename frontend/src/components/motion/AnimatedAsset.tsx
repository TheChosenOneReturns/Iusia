import { useEffect, useState, type ComponentType } from 'react'
import { StateIllustration } from '../ui/StateIllustration'
import { getRiveRuntime, riveFileExists, riveSpecs, type AssetName, type RiveAssetProps } from './riveRuntime'
import { ExpedienteSvg, GuardadoSvg, SelloSvg } from './svgAssets'

export interface AnimatedAssetProps {
  name: AssetName
  /** Estado del dominio: 'paso-2', 'calculado', 'impreso'… */
  state: string
  inputs?: Record<string, number | boolean>
  /** Texto que el asset muestra (por ejemplo, la versión de datos del sello). Viene de la API, nunca un monto. */
  text?: string
  /** Si el asset comunica algo, su descripción; si no, queda oculto a los lectores de pantalla. */
  label?: string
  onSettled?: () => void
  className?: string
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export interface SvgAssetProps {
  state: string
  inputs: Record<string, number | boolean>
  text?: string
  reduced: boolean
  onSettled?: () => void
}

const svgAssets: Record<AssetName, ComponentType<SvgAssetProps>> = {
  expediente: ExpedienteSvg,
  sello: SelloSvg,
  loader: () => <StateIllustration name="loader-expediente" size={64} />,
  guardado: GuardadoSvg,
  exportado: () => <StateIllustration name="exportado" size={96} />,
}

/**
 * Adaptador de los assets animados (DESIGN.md §10.5). La pantalla le pasa un estado del dominio y no sabe si
 * corre SVG o Rive. Rive solo se usa si hay un runtime registrado, existe `public/rive/<name>.riv`, no hay
 * movimiento reducido y el archivo carga; ante cualquier falla, el SVG.
 */
export function AnimatedAsset({ name, state, inputs = {}, text, label, onSettled, className }: AnimatedAssetProps) {
  const [reduced] = useState(prefersReducedMotion)
  const [Rive, setRive] = useState<ComponentType<RiveAssetProps>>()
  const [failed, setFailed] = useState(false)
  const src = `/rive/${name}.riv`

  useEffect(() => {
    const load = getRiveRuntime()
    if (!load || reduced) return
    let active = true
    void riveFileExists(src).then(async (exists) => {
      if (!exists || !active) return
      try {
        const module = await load()
        if (active) setRive(() => module.default)
      } catch {
        if (active) setFailed(true)
      }
    })
    return () => {
      active = false
    }
  }, [src, reduced])

  const Svg = svgAssets[name]
  return (
    <span className={`animated-asset ${className ?? ''}`.trim()} data-asset={name} data-state={state}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {Rive && !failed ? (
        <Rive src={src} {...riveSpecs[name]} state={state} inputs={inputs} reduced={reduced}
          onSettled={onSettled} onError={() => setFailed(true)} />
      ) : (
        <Svg state={state} inputs={inputs} text={text} reduced={reduced} onSettled={onSettled} />
      )}
    </span>
  )
}
