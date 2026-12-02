import type { ComponentType } from 'react'

/**
 * Rive preparado y apagado (DESIGN.md §10.5). La dependencia `@rive-app/react-canvas` no se instala hasta que
 * exista el primer `.riv`: Vite no puede resolver un `import()` de un paquete ausente. Cuando llegue, se escribe
 * un componente que use su `useRive` y `useStateMachineInput` con estas props, y se registra una sola vez:
 *
 *   registerRiveRuntime(() => import('./riveCanvas'))
 *
 * Hasta entonces `AnimatedAsset` usa siempre el SVG.
 */

export type AssetName = 'expediente' | 'sello' | 'loader' | 'guardado' | 'exportado'

export interface RiveAssetProps {
  src: string
  artboard: string
  stateMachine: string
  /** Estado del dominio, traducido a las entradas de la máquina. */
  state: string
  inputs: Record<string, number | boolean>
  reduced: boolean
  onSettled?: () => void
  /** Si el archivo no carga, el componente llama a esto y `AnimatedAsset` vuelve al SVG. */
  onError: () => void
}

export interface RiveRuntimeModule {
  default: ComponentType<RiveAssetProps>
}

/** Artboards y máquinas de cada `.riv`, tal como los especifica DESIGN.md §10.5. */
export const riveSpecs: Record<AssetName, { artboard: string; stateMachine: string }> = {
  expediente: { artboard: 'Expediente', stateMachine: 'Legajo' },
  sello: { artboard: 'Sello', stateMachine: 'Sello' },
  loader: { artboard: 'Loader', stateMachine: 'Calculo' },
  guardado: { artboard: 'Guardado', stateMachine: 'Guardado' },
  exportado: { artboard: 'Exportado', stateMachine: 'Exportado' },
}

let loader: (() => Promise<RiveRuntimeModule>) | undefined

export function registerRiveRuntime(load: (() => Promise<RiveRuntimeModule>) | undefined) {
  loader = load
}

export function getRiveRuntime() {
  return loader
}

const available = new Map<string, Promise<boolean>>()

/** ¿Existe `public/rive/<name>.riv`? Se pregunta una vez por archivo y solo si hay un runtime registrado. */
export function riveFileExists(src: string) {
  if (!available.has(src)) {
    available.set(src, fetch(src, { method: 'HEAD' }).then((response) => response.ok).catch(() => false))
  }
  return available.get(src)!
}

/** Para las pruebas: olvida qué archivos se consultaron. */
export function resetRiveCache() {
  available.clear()
}
