import type { ReactNode } from 'react'

/** Algo más para leer, a pedido (DESIGN.md §21.1bu): un botón con «+» y, debajo, su hoja. Al imprimir sale abierta, salvo con `soloPantalla`. */
export function Solapa({ nombre, abierta, onAbrir, soloPantalla = false, className = '', children }: {
  nombre: ReactNode
  abierta?: boolean
  onAbrir?: (abierta: boolean) => void
  soloPantalla?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <details className={`solapa ${soloPantalla ? 'no-print' : 'print-keep'} ${className}`.trim()} open={abierta} onToggle={(event) => onAbrir?.(event.currentTarget.open)}>
      <summary><i className="solapa-mas" aria-hidden="true" /><span>{nombre}</span></summary>
      <div className="solapa-hoja">{children}</div>
    </details>
  )
}
