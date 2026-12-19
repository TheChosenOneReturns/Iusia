import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { enfocarPrimerError } from './erroresDelMotor'

/** Un dato que el motor rechazó y que se corrige en otra pantalla. Viaja en el estado de la navegación. */
export interface PorCorregir {
  /** La ruta del dato en la pantalla de destino, por ejemplo `servicios.0.hasta`. */
  campo: string
  problema: string
}

/** Dónde se corrige un dato que la pantalla usa pero no muestra. */
export interface OtraPantalla {
  to: string
  campo: string
  /** Completa «Corregir «…»»: «en la carga», «en Liquidación». */
  lugar: string
}

const leer = (state: unknown) => (state as { corregir?: PorCorregir } | null)?.corregir

/**
 * Si se llegó desde «Corregir» de otra pantalla, marca el dato y le da el foco. Una sola vez: después saca el aviso del
 * historial, para que volver atrás no marque como error algo ya corregido.
 */
export function useLlegaPorCorregir(aplicar: (campo: string, problema: string) => void) {
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  const aplicado = useRef<PorCorregir>(undefined)
  useEffect(() => {
    const pendiente = leer(state)
    if (!pendiente || aplicado.current === pendiente) return
    aplicado.current = pendiente
    aplicar(pendiente.campo, pendiente.problema)
    void navigate(pathname, { replace: true, state: null })
    enfocarPrimerError(document.querySelector('main'))
  })
}
