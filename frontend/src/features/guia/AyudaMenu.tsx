import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { BookOpen, MousePointerClick, Route } from 'lucide-react'
import { ShellLink } from '../../components/layout/ShellLink'
import { empezarGuia } from '../../lib/guia'
import { porPantalla, PRIMER_CASO } from './recorridos'
import './guia.css'

/** Lo que abre «Guía» en la barra de arriba: la pantalla a la vista, el recorrido completo y todas las herramientas. */
export function AyudaMenu({ id, onClose }: { id: string; onClose: () => void }) {
  const { pathname } = useLocation()
  const menu = useRef<HTMLDivElement>(null)
  const deLaPantalla = porPantalla[pathname]
  const alCerrar = useRef(onClose)
  useEffect(() => { alCerrar.current = onClose })

  useEffect(() => {
    menu.current?.querySelector<HTMLElement>('button, a')?.focus()
    const alTeclado = (event: KeyboardEvent) => { if (event.key === 'Escape') alCerrar.current() }
    // El botón que la abre también la cierra: el clic en él no cuenta como afuera.
    const alTocar = (event: PointerEvent) => {
      if (!menu.current?.parentElement?.contains(event.target as Node)) alCerrar.current()
    }
    document.addEventListener('keydown', alTeclado)
    document.addEventListener('pointerdown', alTocar)
    return () => {
      document.removeEventListener('keydown', alTeclado)
      document.removeEventListener('pointerdown', alTocar)
    }
  }, [])

  function empezar(recorrido: string) {
    onClose()
    empezarGuia(recorrido)
  }

  return (
    <div ref={menu} id={id} role="group" aria-label="Guía de Iusia" className="ayuda-menu">
      {deLaPantalla && (
        <button type="button" className="ayuda-opcion" onClick={() => empezar(pathname)}>
          <MousePointerClick aria-hidden="true" size={20} strokeWidth={1.75} />
          <span><strong>Cómo se usa esta pantalla</strong><small>{deLaPantalla.titulo}, en menos de un minuto</small></span>
        </button>
      )}
      <button type="button" className="ayuda-opcion" onClick={() => empezar(PRIMER_CASO)}>
        <Route aria-hidden="true" size={20} strokeWidth={1.75} />
        <span><strong>Recorrer un caso completo</strong><small>De la carga a la entrega, con un caso de ejemplo</small></span>
      </button>
      <ShellLink to="/guia" className="ayuda-opcion" onClick={onClose}>
        <BookOpen aria-hidden="true" size={20} strokeWidth={1.75} />
        <span><strong>Todas las herramientas</strong><small>Qué responde cada una y qué necesita</small></span>
      </ShellLink>
    </div>
  )
}
