import './landing.css'
import './secciones.css'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useDataVersion, useDatosVencidos, useVersionesDelServidor } from '../../api/useDataVersion'
import { Marca } from '../../components/brand/Marca'
import { NombreIusia } from '../../components/brand/NombreIusia'
import { ShellLink } from '../../components/layout/ShellLink'
import { useSession } from '../../lib/casos/session'
import { movimientoPermitido } from '../../lib/movimiento'
import { Cierre } from './Cierre'
import { CifraDictada } from './CifraDictada'
import { ComoFunciona } from './ComoFunciona'
import { ConstanciaDeEjemplo } from './ConstanciaDeEjemplo'
import { DatosAlDia } from './DatosAlDia'
import { ContextoDeEntorno, useAcceso, type Acceso, type DatosDelServidor, type EntornoLanding, type PropsDeEnlaceDeModulo } from './entorno'
import { Heroe } from './Heroe'
import { BarraEmisionScroll, ProveedorMotionLanding } from './MotionLanding'
import { OficialYJudicial } from './OficialYJudicial'
import { BandaEmision } from './OrnamentosLanding'
import { Preguntas } from './Preguntas'
import { Privacidad } from './Privacidad'
import { QueCalcula } from './QueCalcula'
import { useScrollspy } from './vista'

/** En la app, la sesión es la de la plataforma: mientras se consulta, los llamados reservan su lugar. */
function useAccesoDeLaApp(): Acceso {
  const { estado } = useSession()
  return estado === 'cargando' ? 'cargando' : estado === 'activa' ? 'abierta' : 'anonimo'
}

/** En la app, los datos del servidor salen de las mismas consultas que usa el marco. */
function useDatosDeLaApp(): DatosDelServidor {
  const version = useDataVersion()
  const vencidos = useDatosVencidos()
  const { motor, huella } = useVersionesDelServidor()
  return { version: version ?? null, vencidos, motor: motor ?? null, huella: huella ?? null }
}

/** En la app, el billete lleva a la pantalla del módulo; sin sesión, al ingreso y de vuelta al módulo. */
function EnlaceDeModuloDeLaApp({ destino, ...resto }: PropsDeEnlaceDeModulo) {
  const acceso = useAccesoDeLaApp()
  const to = acceso === 'abierta' ? destino.ruta : `/ingresar?volver=${encodeURIComponent(destino.ruta)}`
  return <ShellLink to={to} {...resto} />
}

/** Las piezas de la landing, en la raíz de la app: con el router y la sesión de la plataforma. */
const ENTORNO_DE_LA_APP: EntornoLanding = {
  Enlace: ShellLink,
  EnlaceDeModulo: EnlaceDeModuloDeLaApp,
  useAcceso: useAccesoDeLaApp,
  useDatosDelServidor: useDatosDeLaApp,
}

/** Título de la pestaña de la landing: fuera del marco nadie lo pone. */
export const TITULO_LANDING = 'Iusia · Cálculo previsional argentino con trazabilidad'

/** Las acciones del encabezado: «Ingresar» y «Crear cuenta», o «Abrir Iusia» con la sesión abierta. */
function AccionesDelEncabezado() {
  const acceso = useAcceso()
  if (acceso === 'abierta') {
    return (
      <div className="landing-acciones">
        <ShellLink to="/inicio" className="landing-cta">Abrir Iusia</ShellLink>
      </div>
    )
  }
  // Mientras se consulta la sesión, el lugar queda reservado (sin saltos) y fuera del recorrido del teclado.
  const esperando = acceso === 'cargando'
  return (
    <div className="landing-acciones" data-espera={esperando || undefined} inert={esperando}>
      <ShellLink to="/ingresar" className="landing-enlace">Ingresar</ShellLink>
      <ShellLink to="/crear-cuenta" className="landing-cta">Crear cuenta</ShellLink>
    </div>
  )
}

/** Las anclas del encabezado (frontend/sitio/DESIGN.md §7, fila 0): en el sitio, las mismas cuatro son páginas. */
const ANCLAS = [
  { id: 'que-calcula', texto: 'Funciones' },
  { id: 'trazabilidad', texto: 'Trazabilidad' },
  { id: 'privacidad', texto: 'Privacidad' },
  { id: 'preguntas', texto: 'Preguntas' },
] as const
const SECCIONES_NAVEGACION = ANCLAS.map(({ id }) => id)

function Encabezado() {
  const navRef = useRef<HTMLElement>(null)
  useScrollspy(navRef, SECCIONES_NAVEGACION)

  return (
    <header className="landing-encabezado">
      <Link to="/" className="landing-marca marca-enlace" aria-label="Iusia, inicio de la página">
        <Marca tamano={32} />
        <NombreIusia className="landing-marca-nombre" />
      </Link>
      <nav ref={navRef} aria-label="Secciones de la página" className="landing-anclas">
        {ANCLAS.map(({ id, texto }) => <a key={id} href={`#${id}`}>{texto}</a>)}
      </nav>
      <AccionesDelEncabezado />
      <BarraEmisionScroll />
    </header>
  )
}

function Pie() {
  const acceso = useAcceso()
  const esperando = acceso === 'cargando'
  return (
    <footer className="landing-pie">
      <div className="landing-contenedor landing-pie-grilla">
        <div className="landing-pie-identidad">
          <span className="landing-pie-marca">
            <Marca tamano={24} />
            <NombreIusia className="landing-pie-nombre" />
          </span>
          <p className="landing-pie-desc">Cálculo previsional argentino con trazabilidad normativa.</p>
        </div>
        <nav aria-label="Enlaces del pie" className="landing-pie-enlaces">
          {ANCLAS.map(({ id, texto }) => <a key={id} href={`#${id}`}>{texto}</a>)}
          <ShellLink to="/verificacion">Verificar una constancia</ShellLink>
          {acceso === 'abierta'
            ? <ShellLink to="/inicio">Abrir Iusia</ShellLink>
            : (
              <>
                <ShellLink to="/crear-cuenta" data-espera={esperando || undefined} inert={esperando}>Crear cuenta</ShellLink>
                <ShellLink to="/ingresar" data-espera={esperando || undefined} inert={esperando}>Ingresar</ShellLink>
              </>
            )}
        </nav>
        <p className="landing-pie-nota">Los ejemplos de este sitio son ficticios: no son datos de una persona real.</p>
      </div>
    </footer>
  )
}

/**
 * La landing pública de Iusia en `/` (DESIGN.md §11.17): la misma portada del sitio (frontend/sitio/DESIGN.md §7),
 * con el router y la sesión de la plataforma. Va fuera de `RequireSession`, en su propio chunk. Los montos salen de
 * los ejemplos dorados del contrato (`ejemplo.ts`): la landing no llama al motor ni calcula.
 */
export function LandingPage() {
  useEffect(() => {
    document.title = TITULO_LANDING
  }, [])
  // Con movimiento permitido, los ornamentos de cada sección esperan su turno para imprimirse.
  const [emision] = useState(() => movimientoPermitido() && typeof IntersectionObserver !== 'undefined')

  return (
    <ContextoDeEntorno value={ENTORNO_DE_LA_APP}>
      <ProveedorMotionLanding>
        <div className="landing" data-emision={emision || undefined}>
          <a href="#contenido" className="skip-link visually-hidden">Saltar al contenido principal</a>
          <Encabezado />
          <main id="contenido" tabIndex={-1} className="landing-main">
            <Heroe />
            <ComoFunciona />
            <CifraDictada />
            <QueCalcula />
            <BandaEmision tono="papel" />
            <OficialYJudicial />
            <ConstanciaDeEjemplo />
            <Privacidad />
            <DatosAlDia />
            <Preguntas />
            <BandaEmision tono="papel" />
            <Cierre />
          </main>
          <Pie />
        </div>
      </ProveedorMotionLanding>
    </ContextoDeEntorno>
  )
}

export default LandingPage
