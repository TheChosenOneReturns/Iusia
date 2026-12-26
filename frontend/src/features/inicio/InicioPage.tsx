import { Suspense, useState } from 'react'
import { ArrowRight, CalendarDays, ClipboardList, FileText, Gavel, Plus, ReceiptText, type LucideIcon } from 'lucide-react'
import { ShellLink } from '../../components/layout/ShellLink'
import { StatusPill } from '../../components/ui/StatusPill'
import { allNavItems, type Modulo } from '../../components/layout/navigation'
import { Marcado } from '../../components/ui/Marcado'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { Vineta, type GrabadoVineta } from '../../components/brand/Vineta'
import { useCaseField } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import { formatPeriodo } from '../../lib/format'
import { usePrimeraVez } from '../../lib/entradas'
import { AbrirSolicitud, ResumenDeAgenda, TusCasos } from '../../routes'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { cieloDe } from './cielo'
import { PorticoIlustracion } from './PorticoIlustracion'
import { preguntas } from './preguntas'

/** Lo que alguien trae a la consulta. Cada uno abre la pantalla que lo recibe (DESIGN.md §11.2). */
const papeles: { to: string; state?: object; titulo: string; detalle: string; icono: LucideIcon; modulo: Modulo; grabado: GrabadoVineta }[] = [
  { to: '/caso', state: { importar: true }, titulo: 'Tengo la Historia Laboral', detalle: 'El PDF de Mi ANSES completa los trabajos y los sueldos. Es lo más rápido.', icono: FileText, modulo: 'carga', grabado: 'pluma' },
  { to: '/caso', titulo: 'Tengo solo los datos', detalle: 'Cargalos a mano. Con un promedio alcanza para estimar.', icono: ClipboardList, modulo: 'carga', grabado: 'legajos' },
  { to: '/liquidacion', titulo: 'Tengo una sentencia', detalle: 'Diferencias e intereses, mes por mes.', icono: Gavel, modulo: 'liquidacion', grabado: 'sello' },
  { to: '/liquidacion', state: { recibo: true }, titulo: 'Tengo un recibo', detalle: 'Leelo y sumá lo cobrado a la liquidación.', icono: ReceiptText, modulo: 'liquidacion', grabado: 'monedas' },
]

const fechaLarga = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** «Sábado 5 de diciembre de 2026»: la fecha del día, como encabeza un escrito. */
function Hoy() {
  const [hoy] = useState(() => new Date())
  const texto = fechaLarga.format(hoy)
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  return <p className="inicio-fecha"><CalendarDays aria-hidden="true" size={15} /><time dateTime={iso}>{texto}</time></p>
}

/** Lo que quedó a medias en esta sesión o, si no hay nada, empezar. Una sola acción principal. */
function Continuar({ calculation }: { calculation?: InitialCalculation }) {
  const result = calculation?.result
  const abierto = useSession().casoAbierto
  const cumple = Boolean(result?.requisitos.length && result.requisitos.every((requisito) => requisito.cumple))
  return (
    <div className="inicio-continuar">
      {result && (
        <section aria-labelledby="inicio-continuar" className="inicio-resumen">
          <h2 id="inicio-continuar" className="inicio-continuar-titulo">Continuar donde dejaste</h2>
          <p className="m-0">Haber inicial, con alta en <time dateTime={result.periodo_alta}>{formatPeriodo(result.periodo_alta)}</time></p>
          <MoneyDisplay amount={result.haber_inicial} className="inicio-valor-facial" />
          {/* Un importe suelto parece un derecho: si faltan requisitos, se dice acá también. */}
          {!cumple && <StatusPill tone="danger">No cumple los requisitos: es una referencia</StatusPill>}
        </section>
      )}
      <ShellLink to={result ? '/haber-inicial' : '/caso'} className="boton-principal is-on-ink">
        {result
          ? <>Ver resultado <ArrowRight aria-hidden="true" size={16} /></>
          : abierto
            ? <>Seguir con «{abierto.nombre}» <ArrowRight aria-hidden="true" size={16} /></>
            : <><Plus aria-hidden="true" size={18} /> Cargar un caso</>}
      </ShellLink>
    </div>
  )
}

export function InicioPage({
  calculation,
  onCalculated,
}: {
  calculation?: InitialCalculation
  onCalculated: (calculation: InitialCalculation) => void
}) {
  const primeraVez = usePrimeraVez('inicio-portico')
  const [cielo] = useState(() => cieloDe(new Date()))
  const [solicitud] = useCaseField<object | undefined>('carga.solicitud', undefined)
  const hayCaso = Boolean(calculation?.request ?? solicitud)
  return (
    <div className="inicio">
      <header className="inicio-portico" data-entra={primeraVez || undefined} data-momento={cielo.momento} style={cielo.estilo}>
        <div className="inicio-portico-texto">
          <div className="inicio-hoy"><Hoy /><Suspense fallback={null}><ResumenDeAgenda /></Suspense></div>
          <h1 id="main-heading" tabIndex={-1} className="display-heading">¿Qué caso trabajamos <Marcado clave="inicio" espera={620} className="inicio-hoy-marca"><em>hoy?</em></Marcado></h1>
          <Continuar calculation={calculation} />
        </div>
        <span className="portico-astro" aria-hidden="true" />
        <PorticoIlustracion />
      </header>

      <div className="inicio-mesa">
        <section aria-labelledby="inicio-empezar" className="inicio-empezar">
          <h2 id="inicio-empezar" className="inicio-seccion-titulo">¿Con qué empezás?</h2>
          <ul role="list" className="atajos">
            {papeles.map(({ to, state, titulo, detalle, icono: Icono, modulo, grabado }) => (
              <li key={titulo}>
                <ShellLink to={to} state={state} className="atajo" data-modulo={modulo}>
                  <span className="atajo-contenido">
                    <Vineta grabado={grabado} className="atajo-vineta" />
                    <span className="atajo-icono"><Icono aria-hidden="true" size={21} strokeWidth={1.8} /></span>
                    <span className="atajo-titulo">{titulo}</span>
                    <span className="atajo-detalle">{detalle}</span>
                  </span>
                </ShellLink>
              </li>
            ))}
          </ul>
          <div className="inicio-otra"><Suspense fallback={null}><AbrirSolicitud onCalculated={onCalculated} /></Suspense></div>
        </section>

        {/* Llega después de la sesión, con su lugar reservado: no corre lo que ya se ve (CLS). */}
        <div className="inicio-casos"><Suspense fallback={null}><TusCasos /></Suspense></div>
      </div>

      <section aria-labelledby="inicio-preguntas" className="inicio-preguntas">
        <div className="inicio-atajos-cabeza">
          <h2 id="inicio-preguntas" className="inicio-seccion-titulo">¿Qué necesitás saber?</h2>
          <ShellLink to="/guia" className="inicio-recientes-todos">Guía de herramientas <ArrowRight aria-hidden="true" size={14} strokeWidth={2} /></ShellLink>
        </div>
        <div className="preguntas">
          {preguntas.map(({ momento, items }, indice) => (
            <section key={momento} aria-labelledby={`inicio-momento-${indice}`}>
              <h3 id={`inicio-momento-${indice}`}>{momento}</h3>
              <ul role="list">
                {items.map(({ to, pregunta, conCaso }) => {
                  const { label, icon: Icono, modulo } = allNavItems.find((item) => item.to === to)!
                  return (
                    <li key={to}>
                      {/* El haber sale de la carga: sin un cálculo, su pantalla está vacía. */}
                      <ShellLink to={to === '/haber-inicial' && !calculation ? '/caso' : to} className="pregunta" data-modulo={modulo}>
                        <Icono aria-hidden="true" size={20} strokeWidth={1.75} />
                        <span>
                          <strong>{pregunta}</strong>
                          <span className="pregunta-nombre">{label}{conCaso && !hayCaso && ', con un caso cargado'}</span>
                        </span>
                      </ShellLink>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  )
}
