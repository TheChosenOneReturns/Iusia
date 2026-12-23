import '../../styles/dibujos.css'
import { useEffect, useState } from 'react'
import { MoneyDisplay } from './TraceabilityPrimitives'
import { AnimatedAsset } from '../motion/AnimatedAsset'
import { Mazo } from '../brand/Mazo'

import { presented } from '../../lib/presented'

/**
 * Cifra protagonista del veredicto (DESIGN.md §9.3, «la tinta se asienta»).
 * Con un resultado nuevo, el mazo golpea (§15.6) y con el golpe el monto **ya
 * con su valor final** se revela de izquierda a derecha y se dibuja la rúbrica
 * debajo. Nunca muestra cifras intermedias.
 */
export function VerdictAmount({ amount, source, seal }: {
  amount: string
  source: object
  /** Texto del sello (momento B), por ejemplo «Datos de 12/2026». Sale de la API; nunca es un monto. */
  seal?: string
}) {
  // `golpe` cuenta los resultados nuevos: cada uno hace golpear al mazo una vez.
  const [state, setState] = useState(() => {
    const arrive = !presented.has(source)
    return { source, arrive, golpe: arrive ? 1 : 0 }
  })
  if (state.source !== source) {
    const arrive = !presented.has(source)
    setState({ source, arrive, golpe: arrive ? state.golpe + 1 : state.golpe })
  }

  useEffect(() => {
    presented.add(source)
  }, [source])

  return (
    <span className="verdict-amount" data-arrive={state.arrive || undefined}>
      <MoneyDisplay amount={amount} className="result-total" />
      <svg className="verdict-rubrica" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M2 8.5C38 3 70 10.5 108 6.5S176 2.5 238 7" pathLength={1} />
      </svg>
      {seal && <AnimatedAsset name="sello" state="impreso" text={seal} className="verdict-seal" />}
      <Mazo golpe={state.golpe} tamano={124} className="verdict-mazo no-print" />
    </span>
  )
}
