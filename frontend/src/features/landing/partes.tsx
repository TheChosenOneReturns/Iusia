import { ArrowRight } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { useAcceso, useEntorno } from './entorno'
import { useEntraEnVista } from './vista'

/**
 * Una sección de la lámina (frontend/sitio/DESIGN.md §5): al entrar en vista marca `data-impreso` y sus ornamentos se
 * imprimen. Solo los ornamentos: el texto y los datos nunca esperan a la animación.
 */
export function Seccion({ id, tono, titulo, className, children }: {
  id?: string
  /** El papel, el papel hondo (las secciones alternas) o una de las dos bandas de noche. */
  tono: 'noche' | 'papel' | 'hondo'
  /** El id del `h2` que la nombra. */
  titulo: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const impreso = useEntraEnVista(ref, { umbral: 0.12 })
  return (
    <section ref={ref} id={id} tabIndex={id ? -1 : undefined} aria-labelledby={titulo} data-impreso={impreso || undefined}
      className={['landing-seccion', `landing-${tono}`, className].filter(Boolean).join(' ')}>
      {children}
    </section>
  )
}

/** El encabezado de una sección: el rótulo chico, el `h2` en Newsreader y la bajada. */
export function EncabezadoDeSeccion({ id, rotulo, titulo, children, centrado = false }: {
  id: string
  rotulo: string
  titulo: ReactNode
  children?: ReactNode
  centrado?: boolean
}) {
  return (
    <div className={['landing-seccion-encabezado', centrado && 'is-centrado'].filter(Boolean).join(' ')}>
      <p className="landing-rotulo">{rotulo}</p>
      <h2 id={id} className="landing-h2">{titulo}</h2>
      {children && <div className="landing-bajada">{children}</div>}
    </div>
  )
}

/** El llamado principal: crear la cuenta, o abrir Iusia si ya hay sesión. Se repite en el héroe y en el cierre. */
export function LlamadoPrincipal({ grande = false }: { grande?: boolean }) {
  const { Enlace } = useEntorno()
  const acceso = useAcceso()
  const clase = ['landing-cta', grande && 'is-grande'].filter(Boolean).join(' ')
  if (acceso === 'abierta') {
    return <Enlace to="/inicio" className={clase}>Abrir Iusia <ArrowRight aria-hidden="true" size={18} /></Enlace>
  }
  // Mientras se consulta la sesión, el lugar queda reservado (sin saltos) y fuera del recorrido del teclado.
  const esperando = acceso === 'cargando'
  return (
    <Enlace to="/crear-cuenta" className={clase} data-espera={esperando || undefined} inert={esperando}
      data-llamado="crear-cuenta">
      Crear cuenta <ArrowRight aria-hidden="true" size={18} />
    </Enlace>
  )
}
