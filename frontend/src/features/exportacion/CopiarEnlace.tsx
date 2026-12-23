import '../../styles/resultados.css'
import { Check, Link2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { showToast } from '../../lib/toast'

/**
 * Copia el enlace a lo que se entregó (E4-03). No lleva permiso: quien lo abre ingresa con su cuenta y tiene que poder
 * ver el caso. `de` dice a qué, para el lector de pantalla y para el botón que va solo con el ícono.
 */
export function CopiarEnlace({ ruta, de, corto = false }: { ruta: string; de: string; corto?: boolean }) {
  const [copiado, setCopiado] = useState(false)
  const espera = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(espera.current), [])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(window.location.origin + ruta)
      setCopiado(true)
      showToast('Enlace copiado. Lo abre quien tenga cuenta en el estudio y pueda ver el caso.')
      window.clearTimeout(espera.current)
      espera.current = window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      showToast('No pudimos copiar el enlace. Abrí la entrega y copialo de la barra de direcciones.', 'info')
    }
  }

  const Icono = copiado ? Check : Link2
  return (
    <button type="button" className={corto ? 'enlace-copiar no-print' : 'inicio-secundario'} aria-label={`Copiar el enlace a ${de}`} title={corto ? 'Copiar el enlace' : undefined}
      onClick={() => void copiar()}>
      <Icono aria-hidden="true" size={16} strokeWidth={1.9} />
      {!corto && (copiado ? 'Enlace copiado' : 'Copiar enlace')}
    </button>
  )
}
