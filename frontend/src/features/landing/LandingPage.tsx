import './landing.css'
import './secciones.css'
import { ArrowDown } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Marca } from '../../components/brand/Marca'
import { NombreIusia } from '../../components/brand/NombreIusia'
import { usePrimeraVez } from '../../components/elenco/entradas'
import { ShellLink } from '../../components/layout/ShellLink'
import { movimientoPermitido } from '../../lib/movimiento'
import { Cierre } from './Cierre'
import { CifraDictada } from './CifraDictada'
import { ConstanciaDeEjemplo } from './ConstanciaDeEjemplo'
import { DatosAlDia } from './DatosAlDia'
import { OficialYJudicial } from './OficialYJudicial'
import { useAcceso } from './ayudas'
import { LlamadoPrincipal } from './partes'
import { Privacidad } from './Privacidad'
import { QueCalcula } from './QueCalcula'
import { cuandoQuedeLibre, usePausado } from './vista'

// El palacio que se construye viaja aparte (el mismo chunk que el acceso) y llega cuando el navegador queda libre.
const PalacioEnObra = lazy(() => import('../../components/brand/palacio/PalacioEnObra').then((m) => ({ default: m.PalacioEnObra })))
// Los aros pesan 66 kB y llegan con el palacio, cuando el navegador queda libre: nunca demoran el h1.
const ArosDelSello = lazy(() => import('../../components/brand/ArosDelSello').then((m) => ({ default: m.ArosDelSello })))

/** Título de la pestaña de la landing: fuera del marco nadie lo pone. */
export const TITULO_LANDING = 'Iusia · Cálculo previsional argentino con trazabilidad'

/** Las acciones del encabezado: «Ingresar» y «Crear cuenta», o «Abrir Iusia» con la sesión abierta. */
function AccionesDelEncabezado() {
  const acceso = useAcceso()
  if (acceso === 'abierta') {
    return (
      <div className="landing-acciones">
        <ShellLink to="/inicio" className="landing-cta is-noche">Abrir Iusia</ShellLink>
      </div>
    )
  }
  // Mientras se consulta la sesión, el lugar queda reservado (sin saltos) y fuera del recorrido del teclado.
  const esperando = acceso === 'cargando'
  return (
    <div className="landing-acciones" data-espera={esperando || undefined} inert={esperando}>
      <ShellLink to="/ingresar" className="landing-enlace-noche">Ingresar</ShellLink>
      <ShellLink to="/crear-cuenta" className="landing-cta is-noche">Crear cuenta</ShellLink>
    </div>
  )
}

function Encabezado() {
  return (
    <header className="landing-encabezado">
      <Link to="/" className="landing-marca marca-enlace" aria-label="Iusia, inicio de la página">
        <Marca tamano={32} />
        <NombreIusia className="landing-marca-nombre" />
      </Link>
      <nav aria-label="Secciones de la página" className="landing-anclas">
        <a href="#que-calcula">Qué calcula</a>
        <a href="#trazabilidad">Trazabilidad</a>
        <a href="#constancia">Verificar una constancia</a>
      </nav>
      <AccionesDelEncabezado />
    </header>
  )
}

/**
 * El héroe, en la noche (DESIGN.md §11.17): el palacio que se construye abajo, con su gloria; los aros del sello y la
 * marca que se levanta; el `h1`, que es texto y se pinta primero. El palacio y los aros llegan cuando el navegador
 * queda libre; los aros se pausan fuera de vista y con la pestaña oculta.
 */
function Heroe() {
  const ref = useRef<HTMLElement>(null)
  const pausado = usePausado(ref)
  // Se construye la primera vez de la carga; al volver a la landing aparece terminado.
  const primeraVez = usePrimeraVez('landing-palacio')
  const [palacio, setPalacio] = useState(false)
  useEffect(() => {
    // Sin un motor que dibuje (matchMedia ausente, como en las pruebas), no se monta.
    if (typeof window.matchMedia !== 'function') return
    return cuandoQuedeLibre(() => setPalacio(true))
  }, [])

  return (
    <section ref={ref} className="landing-heroe landing-noche" aria-labelledby="landing-titulo"
      data-paused={pausado || undefined} data-obra={(palacio && primeraVez) || undefined}>
      {palacio && (
        <Suspense fallback={null}>
          <PalacioEnObra animar={primeraVez} className="landing-palacio" />
        </Suspense>
      )}
      <div className="landing-heroe-contenido">
        <span className="landing-sello" aria-hidden="true">
          {palacio && (
            <Suspense fallback={null}>
              <ArosDelSello animar={primeraVez} className="landing-aros" />
            </Suspense>
          )}
          <Marca tamano={84} animar className="landing-marca-grande" />
        </span>
        <h1 id="landing-titulo" className="landing-titulo">
          Cálculo previsional que se defiende <span className="landing-titulo-acento">número por número</span>
        </h1>
        <p className="landing-lema">Cada monto, con su fórmula, su norma y su fuente.</p>
        <div className="landing-heroe-acciones">
          <LlamadoPrincipal grande />
          <a href="#trazabilidad" className="landing-secundario is-noche is-grande">
            Ver un cálculo <ArrowDown aria-hidden="true" size={18} />
          </a>
        </div>
      </div>
    </section>
  )
}

function Pie() {
  const acceso = useAcceso()
  return (
    <footer className="landing-pie landing-noche">
      <span className="landing-pie-marca">
        <Marca tamano={24} />
        <NombreIusia className="landing-pie-nombre" />
      </span>
      <nav aria-label="Enlaces del pie" className="landing-pie-enlaces">
        <ShellLink to="/verificacion">Verificar una constancia</ShellLink>
        {acceso === 'abierta'
          ? <ShellLink to="/inicio">Abrir Iusia</ShellLink>
          : <ShellLink to="/ingresar" data-espera={acceso === 'cargando' || undefined}>Ingresar</ShellLink>}
      </nav>
      <p className="landing-pie-nota">Los ejemplos de esta página son ficticios: no son datos de una persona real.</p>
    </footer>
  )
}

/**
 * La landing pública de Iusia en `/` (DESIGN.md §11.17), «La emisión»: la página se imprime como un documento de
 * valor mientras se baja. Va fuera de `RequireSession`, en su propio chunk. Los montos salen de los ejemplos dorados
 * del contrato (`ejemplo.ts`): la landing no llama al motor ni calcula.
 */
export function LandingPage() {
  useEffect(() => {
    document.title = TITULO_LANDING
  }, [])
  // Con movimiento permitido, los ornamentos de cada sección esperan su turno para imprimirse.
  const [emision] = useState(() => movimientoPermitido() && typeof IntersectionObserver !== 'undefined')

  return (
    <div className="landing" data-emision={emision || undefined}>
      <a href="#contenido" className="skip-link visually-hidden">Saltar al contenido principal</a>
      <Encabezado />
      <main id="contenido" tabIndex={-1} className="landing-main">
        <Heroe />
        <CifraDictada />
        <OficialYJudicial />
        <QueCalcula />
        <ConstanciaDeEjemplo />
        <Privacidad />
        <DatosAlDia />
        <Cierre />
      </main>
      <Pie />
    </div>
  )
}

export default LandingPage
