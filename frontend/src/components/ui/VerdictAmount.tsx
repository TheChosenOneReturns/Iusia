import '../../styles/dibujos.css'
import { useEffect, useRef, useState } from 'react'
import { MoneyDisplay } from './TraceabilityPrimitives'
import { AnimatedAsset } from '../motion/AnimatedAsset'
import { Mazo } from '../brand/Mazo'

import { gestosPermitidos } from '../../lib/movimiento'
import { presented } from '../../lib/presented'

/**
 * Cifra protagonista del veredicto (DESIGN.md §9.3, «la tinta se asienta»).
 * Con un resultado nuevo, el mazo golpea (§15.6) y con el golpe el monto **ya
 * con su valor final** se revela de izquierda a derecha y se dibuja la rúbrica
 * debajo. Nunca muestra cifras intermedias.
 */
export function VerdictAmount({ amount, source, seal, mazo = true }: {
  amount: string
  source: object
  /** Texto del sello (momento B), por ejemplo «Datos de 12/2026». Sale de la API; nunca es un monto. */
  seal?: string
  /** Sin el golpe: cuando hay dos importes, uno al lado del otro. */
  mazo?: boolean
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

  // Con un resultado nuevo, después del golpe viene la pluma y hace la rúbrica. Si no viene, se dibuja sola (dibujos.css).
  const rubrica = useRef<SVGPathElement>(null)
  useEffect(() => {
    const linea = rubrica.current
    if (!state.arrive || !linea || !gestosPermitidos()) return
    let vigente = true
    let soltar: (() => void) | undefined
    const traer = import('../../lib/pluma')
    const reloj = window.setTimeout(() => {
      traer.then((p) => {
        if (!vigente || !p.vienePluma()) return
        linea.dataset.pluma = ''
        soltar = () => p.soltar(linea)
        return p.trazar(linea, { ms: 460, vuelo: 300, prioridad: true })
      }).catch(() => undefined)
    }, 380)
    return () => {
      vigente = false
      window.clearTimeout(reloj)
      soltar?.()
      delete linea.dataset.pluma
    }
  }, [state.golpe, state.arrive])

  return (
    <span className="verdict-amount" data-arrive={state.arrive || undefined}>
      <MoneyDisplay amount={amount} className="result-total" />
      <svg className="verdict-rubrica" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path ref={rubrica} d="M2 8.5C38 3 70 10.5 108 6.5S176 2.5 238 7" pathLength={1} />
      </svg>
      {seal && <AnimatedAsset name="sello" state="impreso" text={seal} className="verdict-seal" />}
      {mazo && <Mazo golpe={state.golpe} tamano={124} className="verdict-mazo no-print" />}
    </span>
  )
}
