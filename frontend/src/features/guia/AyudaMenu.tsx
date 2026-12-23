import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { BookOpen, MousePointerClick, Route } from 'lucide-react'
import { ShellLink } from '../../components/layout/ShellLink'
import { empezarGuia } from '../../lib/guia'
import { allNavItems } from '../../components/layout/navigation'
import { buscar, estaElegida } from './escena'
import { PRIMER_CASO, recorridoDe } from './recorridos'
import './guia.css'

/** Lo que se deja libre contra el borde de la ventana. */
const MARGEN = 14

/** Lo que abre «Guía» en la barra de arriba: la pantalla a la vista, el recorrido completo y todas las herramientas. */
export function AyudaMenu({ id, onClose }: { id: string; onClose: () => void }) {
  const { pathname } = useLocation()
  const menu = useRef<HTMLDivElement>(null)
  const deLaPantalla = recorridoDe(pathname)
  const Icono = allNavItems.find(({ to }) => pathname === to || pathname.startsWith(`${to}/`))?.icon ?? MousePointerClick
  /** Con otra pestaña a la vista («Papelera»), empieza por la parte que la explica. */
  const [desde] = useState(() => Math.max(0, deLaPantalla?.pasos.findIndex(({ tema, vista }) => {
    const pestana = tema && vista ? buscar(vista) : undefined
    return pestana && estaElegida(pestana)
  }) ?? 0))
  const tema = deLaPantalla?.pasos[desde].tema
  /** Las partes a las que se puede ir directo: las que están en la pantalla o en otra de sus pestañas. */
  const [atajos] = useState(() => (deLaPantalla?.pasos ?? []).flatMap(({ atajo, vista, objetivo }, paso) =>
    atajo && buscar(vista && !estaElegida(buscar(vista) ?? document.body) ? vista : objetivo!) ? [{ atajo, paso }] : []))
  const alCerrar = useRef(onClose)
  useEffect(() => { alCerrar.current = onClose })

  // Sale debajo de su botón. Si la barra lo deja muy a la izquierda, se corre lo que haga falta para entrar.
  useLayoutEffect(() => {
    const ubicar = () => {
      const caja = menu.current
      if (!caja) return
      caja.style.marginInlineEnd = ''
      const falta = MARGEN - caja.getBoundingClientRect().left
      if (falta > 0) caja.style.marginInlineEnd = `${-falta}px`
    }
    ubicar()
    window.addEventListener('resize', ubicar)
    return () => window.removeEventListener('resize', ubicar)
  }, [])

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

  function empezar(recorrido: string, paso = 0) {
    onClose()
    empezarGuia(recorrido, paso)
  }

  return (
    <div ref={menu} id={id} role="group" aria-label="Guía de Iusia" className="ayuda-menu">
      {deLaPantalla && (
        <button type="button" className="ayuda-opcion" onClick={() => empezar(pathname, desde)}>
          <Icono aria-hidden="true" size={20} strokeWidth={1.75} />
          <span><strong>{tema ? `Cómo funciona ${tema}` : 'Cómo se usa esta pantalla'}</strong><small>{deLaPantalla.titulo}, en menos de un minuto</small></span>
        </button>
      )}
      {atajos.length > 1 && (
        <div role="group" aria-label="Ir directo a una parte" className="ayuda-atajos">
          {atajos.map(({ atajo, paso }) => <button key={atajo} type="button" onClick={() => empezar(pathname, paso)}>{atajo}</button>)}
        </div>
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
