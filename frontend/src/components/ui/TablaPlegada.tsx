import '../../styles/resultados.css'
import { ChevronDown, Table2 } from 'lucide-react'
import type { ReactNode } from 'react'

/** Los números en tabla, para quien los quiere uno al lado del otro. En pantalla empieza plegada; en papel sale abierta. */
export function TablaPlegada({ rotulo, abierta = false, children }: { rotulo: string; abierta?: boolean; children: ReactNode }) {
  return (
    <details className="tabla-plegada" open={abierta}>
      <summary><Table2 aria-hidden="true" size={16} /> {rotulo} <ChevronDown aria-hidden="true" size={15} className="campo-opcional-chevron" /></summary>
      <div className="tabla-plegada-cuerpo">{children}</div>
    </details>
  )
}
