import type { LucideIcon } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { Vineta, type GrabadoVineta } from '../brand/Vineta'
import { Filete } from './Filete'
import { Marcado } from './Marcado'

/**
 * El encabezado de toda pantalla de trabajo (DESIGN.md §10.3): el ícono del módulo con su denominación, el título y
 * una línea de propósito. Las acciones (por ejemplo «Entregar») van a la derecha. Con `vineta`, el grabado de la
 * pantalla va detrás, a la derecha (§3.3.2).
 */
export function PageHeader({ icon: Icon, title, children, actions, before, headingRef, describedBy, vineta }: {
  icon: LucideIcon
  title: ReactNode
  /** La línea de propósito, debajo del título. */
  children?: ReactNode
  actions?: ReactNode
  /** Lo que va arriba del título, como «Volver a los casos». */
  before?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
  describedBy?: string
  /** El grabado de la pantalla, detrás del encabezado. */
  vineta?: GrabadoVineta
}) {
  const className = ['pagina-encabezado', actions && 'con-acciones', vineta && 'con-vineta'].filter(Boolean).join(' ')
  return (
    <header className={className}>
      {vineta && <Vineta grabado={vineta} />}
      <span className="pagina-modulo no-print" aria-hidden="true"><Icon size={22} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-1.5">
        {before}
        <h1 id="main-heading" ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="display-heading scroll-mt-5">
          {typeof title === 'string' ? <Marcado clave={title} espera={420}>{title}</Marcado> : title}
        </h1>
        {children && <div className="no-print m-0 text-slate-700 prose-measure">{children}</div>}
        {/* El filete grabado de la pantalla (DESIGN.md §3.3.4): solo decoración. */}
        <Filete className="no-print" />
      </div>
      {actions && <div className="no-print justify-self-end">{actions}</div>}
    </header>
  )
}
