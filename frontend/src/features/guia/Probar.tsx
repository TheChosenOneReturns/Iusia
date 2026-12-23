import { useEffect, useRef, useState } from 'react'
import { useCaseStore } from '../../lib/caso/caseStore'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'
import { variantes } from './demostracion'
import { esElEjemplo } from './ejemplo'

/**
 * «Cambiá un dato y mirá»: rehace el cálculo del ejemplo con otro dato. El importe lo da siempre el motor. Al dejar el
 * paso, el ejemplo vuelve a quedar como estaba. Con un caso propio no se muestra.
 */
export function Probar() {
  const store = useCaseStore()
  const [elegida, setElegida] = useState(0)
  const [pidiendo, setPidiendo] = useState(false)
  const [fallo, setFallo] = useState(false)
  const pedido = useRef(0)
  const original = useRef<InitialCalculation>(undefined)

  useEffect(() => {
    if (!store) return
    original.current ??= store.get<InitialCalculation | undefined>('haber.calculo')
    return () => {
      pedido.current += 1
      if (original.current && esElEjemplo(store)) store.load({ 'haber.calculo': original.current })
    }
  }, [store])

  async function probar(indice: number) {
    if (indice === elegida || !store || !esElEjemplo(store)) return
    const este = (pedido.current += 1)
    setElegida(indice)
    setFallo(false)
    if (indice === 0 && original.current) return store.load({ 'haber.calculo': original.current })
    setPidiendo(true)
    const respuesta = await calculateInitial(variantes[indice].solicitud, false).catch(() => undefined)
    if (este !== pedido.current) return
    setPidiendo(false)
    const calculo = respuesta && 'calculation' in respuesta ? respuesta.calculation : undefined
    if (calculo) store.load({ 'haber.calculo': calculo })
    else setFallo(true)
  }

  return (
    <div className="guia-probar" role="group" aria-label="Dato que cambia" aria-busy={pidiendo}>
      {variantes.map(({ nombre }, i) => (
        <button key={nombre} type="button" className="guia-opcion" aria-pressed={i === elegida} onClick={() => void probar(i)}>{nombre}</button>
      ))}
      {fallo && <p role="status">No llegó el cálculo. Probá de nuevo o seguí con el recorrido.</p>}
    </div>
  )
}
