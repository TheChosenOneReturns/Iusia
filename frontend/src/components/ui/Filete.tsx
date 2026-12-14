import { useId } from 'react'
import fileteSvg from '../../assets/grabados/filete.svg?raw'

/** Los dos trazos del grabado (líneas finas y gruesas), tal como vienen en el archivo. */
const trazos = [...fileteSvg.matchAll(/<path\b[^>]*>/g)].map(([etiqueta]) => ({
  d: etiqueta.match(/\sd="([^"]+)"/)?.[1] ?? '',
  ancho: etiqueta.match(/\sstroke-width="([\d.]+)"/)?.[1] ?? '1',
}))

/**
 * El filete grabado bajo el título de cada pantalla (DESIGN.md §3.3.4): una roseta con volutas y líneas que se
 * afinan. Al entrar se abre desde el centro hacia los extremos, con un solo recorte para todo el grabado: antes cada
 * uno de sus 43 trazos se dibujaba por su cuenta y, sumados a la transición de la pantalla, trababan un equipo lento.
 * Solo decoración.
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
      {trazos.map(({ ancho, d }, indice) => <path key={indice} d={d} strokeWidth={ancho} />)}
    </svg>
  )
}
