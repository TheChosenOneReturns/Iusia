import '../../styles/resultados.css'
import { CheckCircle2, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { components } from '../../api/schema'
import { medidaDelRequisito } from '../../lib/requisitos'
import { StatusPill } from './StatusPill'

/**
 * Cada requisito con lo que tiene y lo que se exige (§21.1bu): la barra es lo que tiene y la marca, lo exigido. Se dibuja solo si
 * el texto de la API trae los dos números; el texto va siempre. Los que no se cumplen van primero, con su salida.
 */
export function RequisitosMedidos({ requisitos, salida }: {
  requisitos: readonly components['schemas']['Requisito'][]
  salida?: (requisito: components['schemas']['Requisito']) => ReactNode
}) {
  const orden = [...requisitos].sort((a, b) => Number(a.cumple) - Number(b.cumple))
  return (
    <ul className="requisitos-medidos" data-pluma="tilda">
      {orden.map((requisito) => {
        const { requisito: nombre, cumple, detalle } = requisito
        const medida = medidaDelRequisito(detalle)
        return (
          <li key={nombre + detalle} data-cumple={cumple || undefined}>
            <span className="requisito-cabeza">
              <strong>{nombre}</strong>
              <StatusPill tone={cumple ? 'positive' : 'danger'} icon={cumple ? CheckCircle2 : XCircle}>{cumple ? 'Cumple' : 'No cumple'}</StatusPill>
            </span>
            {medida && (
              <span className="requisito-medida" aria-hidden="true">
                <i style={{ inlineSize: `${medida.tenido}%` }} /><b style={{ insetInlineStart: `${medida.exigido}%` }} />
              </span>
            )}
            <span className="requisito-detalle">{detalle}</span>
            {!cumple && salida?.(requisito)}
          </li>
        )
      })}
    </ul>
  )
}
