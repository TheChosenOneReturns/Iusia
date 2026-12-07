import { useMemo } from 'react'
import { encode } from 'uqr'
import { trazadoQr } from '../../lib/qr'

/** Módulos claros alrededor del código: los lectores necesitan ese margen para encontrarlo. */
const MARGEN = 2

/**
 * Código QR de un enlace, en SVG y sin pasar por un canvas, para que se imprima nítido a cualquier tamaño
 * (DESIGN.md §16.2). Siempre oscuro sobre claro, también en el tema oscuro: hay lectores que no leen el invertido.
 * Corrección de errores M (≈15 %), suficiente para un papel doblado o una fotocopia.
 */
export function CodigoQr({ valor, etiqueta, className = '' }: { valor: string; etiqueta: string; className?: string }) {
  const { lado, d } = useMemo(() => {
    const qr = encode(valor, { ecc: 'M', border: 0 })
    return { lado: qr.size, d: trazadoQr(qr.data) }
  }, [valor])
  const total = lado + MARGEN * 2
  return (
    <svg role="img" aria-label={etiqueta} viewBox={`${-MARGEN} ${-MARGEN} ${total} ${total}`}
      className={`codigo-qr ${className}`.trim()} shapeRendering="crispEdges" data-modulos={lado}>
      <rect x={-MARGEN} y={-MARGEN} width={total} height={total} className="codigo-qr-fondo" />
      <path d={d} className="codigo-qr-modulos" />
    </svg>
  )
}
