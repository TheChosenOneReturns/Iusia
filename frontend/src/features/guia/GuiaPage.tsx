import { useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { BookOpen, Calculator, Check, ClipboardList, Compass, Play, PlayCircle, Send, TrendingUp, type LucideIcon } from 'lucide-react'
import { allNavItems } from '../../components/layout/navigation'
import { ShellLink } from '../../components/layout/ShellLink'
import { PageHeader } from '../../components/ui/PageHeader'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { dondeQuedo, empezarGuia, recorridosVistos, useGuia } from '../../lib/guia'
import { navigateWithTransition } from '../../lib/viewTransition'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { preguntas, type RutaDelMenu } from '../inicio/preguntas'
import { esElEjemplo, hayAlgoPropio } from './ejemplo'
import { enVivo, PRIMER_CASO, recorridoDe } from './recorridos'
import { useReordenar } from './reordenar'
import './guia.css'

/** Lo que una persona puede tener en la mano cuando llega. */
const PAPELES = { historia: 'La Historia Laboral', detalle: 'Lo que otorgó ANSES', recibo: 'Un recibo de haberes', sentencia: 'Una sentencia', datos: 'Solo los datos' } as const
type Papel = keyof typeof PAPELES

interface Ficha { necesitas: string; obtenes: string; con: readonly Papel[] }

/** Qué pide y qué devuelve cada herramienta. Solo lo que la pantalla hace. */
const fichas: Partial<Record<RutaDelMenu, Ficha>> = {
  '/derecho': { necesitas: 'Sexo, fecha de nacimiento y los trabajos.', obtenes: 'Si ya cumple, qué le falta y qué otras vías tiene.', con: ['historia', 'datos'] },
  '/haber-inicial': { necesitas: 'La carga del caso: datos, servicios y sueldos, o un promedio.', obtenes: 'El haber, el neto estimado y la cuenta paso a paso, con sus normas.', con: ['historia', 'datos'] },
  '/encuadre': { necesitas: 'Un caso cargado, con el régimen de cada servicio.', obtenes: 'Todas las vías posibles, cuáles se cumplen y cuánto paga cada una.', con: ['historia'] },
  '/moratoria': { necesitas: 'Los trabajos del caso.', obtenes: 'Cuántos meses faltan y cuáles se pueden regularizar con cada ley.', con: ['historia', 'datos'] },
  '/retiro-invalidez': { necesitas: 'La fecha de la invalidez y los sueldos de los 60 meses anteriores.', obtenes: 'El ingreso base, el retiro y sus requisitos.', con: ['historia', 'datos'] },
  '/pension': { necesitas: 'Los datos de quien falleció y de cada familiar.', obtenes: 'Quién tiene derecho y cuánto le toca a cada uno.', con: ['recibo', 'datos'] },
  '/conciliacion': { necesitas: 'Un caso cargado y el detalle del beneficio.', obtenes: 'En qué difieren, desde qué mes y cuánto pesa cada causa.', con: ['detalle'] },
  '/movilidad': { necesitas: 'Un haber, desde qué mes y hasta cuál.', obtenes: 'El haber de cada mes, por ley o como manda una sentencia.', con: ['detalle', 'recibo', 'sentencia', 'datos'] },
  '/comparativo': { necesitas: 'Un caso cargado.', obtenes: 'Qué paga cada criterio: el haber de hoy, la diferencia y el retroactivo.', con: ['historia', 'detalle'] },
  '/liquidacion': { necesitas: 'El haber que fijó el fallo, la fecha del reclamo y lo cobrado.', obtenes: 'Diferencias, aguinaldo e intereses mes por mes, con el total.', con: ['sentencia', 'recibo'] },
  '/calculadoras': { necesitas: 'Uno o varios importes con su fecha.', obtenes: 'Los intereses, el importe actualizado o el pase a pesos de una moneda anterior.', con: ['datos'] },
  '/indices': { necesitas: 'Nada: elegís la serie y el período.', obtenes: 'Los valores mes por mes, con su fuente oficial.', con: ['datos'] },
}

const camino: { nombre: string; icono: LucideIcon }[] = [
  { nombre: 'Cargar', icono: ClipboardList },
  { nombre: 'Calcular', icono: Calculator },
  { nombre: 'Entender', icono: BookOpen },
  { nombre: 'Seguir', icono: TrendingUp },
  { nombre: 'Entregar', icono: Send },
]

/** La guía de herramientas (DESIGN.md §11.20): qué responde cada una, qué necesita y cómo se usa, sobre la pantalla real. */
export function GuiaPage() {
  const navigate = useNavigate()
  const [papel, setPapel] = useState<Papel>()
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [vistos] = useState(recorridosVistos)
  const store = useCaseStore()
  /** Sin nada propio cargado, estas herramientas se muestran funcionando. */
  const [vivo] = useState(() => !hayAlgoPropio(store))
  const guiaActiva = useGuia()
  // Si se cerró a mitad de camino, se puede seguir: el ejemplo tiene que estar todavía, y el resultado si ya se llegó a él.
  const quedo = guiaActiva ? undefined : dondeQuedo(PRIMER_CASO)
  const { pasos } = recorridoDe(PRIMER_CASO)!
  const sigue = quedo !== undefined && quedo < pasos.length && esElEjemplo(store)
    && (calculo || quedo < pasos.findIndex(({ espera }) => espera)) ? quedo : undefined
  const pagina = useRef<HTMLDivElement>(null)
  useReordenar(pagina, papel)

  function mostrar(ruta: string) {
    empezarGuia(ruta)
    navigateWithTransition((to) => void navigate(to), '/guia', ruta)
  }

  const momentos = preguntas
    .map(({ momento, items }) => ({ momento, items: items.filter(({ to }) => !papel || fichas[to]?.con.includes(papel)) }))
    .filter(({ items }) => items.length > 0)

  return (
    <div ref={pagina} className="guia-pagina">
      <PageHeader icon={Compass} title="Guía de herramientas" vineta="legajos">
        Qué responde cada herramienta, qué necesita y cómo se usa.
      </PageHeader>

      <section aria-labelledby="guia-recorrido" className="guia-portada">
        <div>
          <h2 id="guia-recorrido">Un caso completo, de la carga a la entrega</h2>
          <p>La guía te lleva por las pantallas de verdad, con un caso de ejemplo que se escribe delante tuyo. No se guarda nada y podés salir cuando quieras.</p>
          <div className="guia-portada-acciones">
            {sigue !== undefined && (
              <button type="button" className="inicio-primario is-on-ink" onClick={() => empezarGuia(PRIMER_CASO, sigue)}>
                <PlayCircle aria-hidden="true" size={18} /> Seguir desde «{pasos[sigue].titulo}»
              </button>
            )}
            <button type="button" className={sigue === undefined ? 'inicio-primario is-on-ink' : 'guia-portada-otra'} onClick={() => empezarGuia(PRIMER_CASO)}>
              {sigue === undefined ? <><PlayCircle aria-hidden="true" size={18} /> Empezar el recorrido</> : 'Empezar de nuevo'}
            </button>
          </div>
        </div>
        <ol className="guia-camino">
          {camino.map(({ nombre, icono: Icono }, i) => <li key={nombre} style={{ '--i': i } as CSSProperties}><span className="guia-camino-icono" aria-hidden="true"><Icono size={18} strokeWidth={1.8} /></span>{nombre}</li>)}
        </ol>
      </section>

      <section aria-labelledby="guia-papel" className="guia-filtro">
        <h2 id="guia-papel">¿Qué tenés a mano?</h2>
        <div role="group" aria-labelledby="guia-papel" className="guia-fichas-filtro">
          <button type="button" className="guia-chip" aria-pressed={!papel} onClick={() => setPapel(undefined)}>Ver todas</button>
          {(Object.keys(PAPELES) as Papel[]).map((clave) => (
            <button key={clave} type="button" className="guia-chip" aria-pressed={papel === clave} onClick={() => setPapel(clave)}>{PAPELES[clave]}</button>
          ))}
        </div>
      </section>

      {momentos.map(({ momento, items }, indice) => (
        <section key={momento} aria-labelledby={`guia-momento-${indice}`} className="guia-momento">
          <h2 id={`guia-momento-${indice}`}>{momento}</h2>
          <ul role="list" className="guia-lista">
            {items.map(({ to, pregunta }) => {
              const { label, icon: Icono, modulo } = allNavItems.find((item) => item.to === to)!
              const ficha = fichas[to]!
              // El haber sale de la carga del caso: sin un cálculo, se empieza por ahí.
              const abre = to === '/haber-inicial' && !calculo ? '/caso' : to
              return (
                <li key={to} data-ficha={to}>
                  <article className="guia-ficha" data-modulo={modulo}>
                    <div className="guia-ficha-cabeza">
                      <span className="guia-ficha-icono" aria-hidden="true"><Icono size={21} strokeWidth={1.8} /></span>
                      <div><h3>{pregunta}</h3><span className="guia-ficha-nombre">{label}</span></div>
                      {vistos.includes(abre) && <span className="guia-ficha-vista"><Check aria-hidden="true" size={13} strokeWidth={2.4} /> Vista</span>}
                    </div>
                    <dl>
                      <dt>Necesita</dt><dd>{ficha.necesitas}</dd>
                      <dt>Te da</dt><dd>{ficha.obtenes}</dd>
                    </dl>
                    <div className="guia-ficha-pie">
                      <button type="button" className="inicio-secundario" onClick={() => mostrar(abre)} aria-label={`Ver cómo se usa ${label}`}>
                        {vivo && abre in enVivo && <Play aria-hidden="true" size={14} />} Ver cómo se usa
                      </button>
                      <ShellLink to={abre} className="inicio-secundario" aria-label={`Abrir ${label}`}>Abrir</ShellLink>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
