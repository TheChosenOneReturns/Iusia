import { lazy, Suspense, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  HeartPulse,
  Plus,
  ReceiptText,
  Scale,
  ShieldCheck,
  TrendingUp,
  Users,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import type { components } from '../../api/schema'
import { ShellLink } from '../../components/layout/ShellLink'
import { CalculatingState } from '../../components/ui/StateIllustration'
import type { Modulo } from '../../components/layout/navigation'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useSession } from '../../lib/casos/session'
import type { DatoRechazado } from '../../lib/erroresDelMotor'
import { useEmpezarCaso } from '../casos/caseActions'
import { criteria } from '../caso/caseLabels'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'
import { usePrimeraVez } from '../../lib/entradas'
import { Vineta, type GrabadoVineta } from '../../components/brand/Vineta'
import { PorticoIlustracion } from './PorticoIlustracion'

type Request = components['schemas']['HaberInicialSolicitud']

// Los casos recientes viajan aparte: Inicio está en el paquete principal y no carga el código de casos.
const RecentCases = lazy(() => import('../casos/RecentCases').then((m) => ({ default: m.RecentCases })))
const ResumenDeAgenda = lazy(() => import('../agenda/ResumenDeAgenda').then((m) => ({ default: m.ResumenDeAgenda })))

type Shortcut = { to: string; state?: object; title: string; detail: string; icon: LucideIcon; modulo: Modulo }

const procedures: (Shortcut & { grabado: GrabadoVineta })[] = [
  { to: '/caso', title: 'Haber inicial', detail: 'Calculá el haber y revisá otras vías.', icon: WalletCards, modulo: 'haber', grabado: 'balanza' },
  { to: '/retiro-invalidez', title: 'Retiro por invalidez', detail: 'Calculá el ingreso base y el retiro.', icon: HeartPulse, modulo: 'retiro', grabado: 'faro' },
  { to: '/pension', title: 'Pensión por fallecimiento', detail: 'Distribuí el haber entre beneficiarios.', icon: Users, modulo: 'pension', grabado: 'arbol' },
  { to: '/moratoria', title: 'Moratoria', detail: 'Revisá qué meses podés regularizar.', icon: CalendarClock, modulo: 'moratoria', grabado: 'reloj-arena' },
  { to: '/movilidad', title: 'Movilidad', detail: 'Actualizá el haber mes a mes.', icon: ChartNoAxesCombined, modulo: 'movilidad', grabado: 'reloj' },
  { to: '/liquidacion', title: 'Liquidación de sentencia', detail: 'Calculá diferencias e intereses.', icon: FileCheck2, modulo: 'liquidacion', grabado: 'monedas' },
]

const tools: (Shortcut & { grabado: GrabadoVineta })[] = [
  { to: '/liquidacion', state: { recibo: true }, title: 'Tengo un recibo', detail: 'Leelo y sumá lo cobrado a la liquidación', icon: ReceiptText, modulo: 'liquidacion', grabado: 'monedas' },
  { to: '/derecho', title: 'Derecho a jubilarse', detail: 'Verificá edad y aportes antes del haber', icon: ShieldCheck, modulo: 'derecho', grabado: 'escudo' },
  { to: '/comparativo', title: 'Comparar escenarios', detail: 'Haberes y retroactivos por criterio', icon: Scale, modulo: 'comparativo', grabado: 'sello' },
  { to: '/calculadoras', title: 'Calculadoras', detail: 'Intereses y actualización de montos', icon: Calculator, modulo: 'calculadoras', grabado: 'abaco' },
  { to: '/indices', title: 'Índices oficiales', detail: 'Series históricas y sus fuentes', icon: TrendingUp, modulo: 'indices', grabado: 'abaco' },
]

function readText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

/** Lo mínimo para reconocer una solicitud de haber inicial; el resto lo valida la API. */
function looksLikeRequest(value: unknown): value is Request {
  if (!value || typeof value !== 'object') return false
  const request = value as Record<string, unknown>
  return typeof request.prestacion === 'string' && Array.isArray(request.servicios) && typeof request.afiliado === 'object'
}

/** El resultado de la sesión se puede retomar sin perder el acceso a la importación. */
function ContinueCase({ calculation }: { calculation?: InitialCalculation }) {
  const result = calculation?.result
  const abierto = useSession().casoAbierto
  return (
    <div className="inicio-continuar">
      {result && (
        <section aria-labelledby="inicio-continuar" className="inicio-resumen">
          <h2 id="inicio-continuar" className="inicio-continuar-titulo">Continuar donde dejaste</h2>
          <p className="m-0">
            Haber inicial · alta <time dateTime={result.periodo_alta}>{formatPeriodo(result.periodo_alta)}</time>
            {' · '}{calculation.criterion ? criteria[calculation.criterion] : 'Modo simulación'} · datos de {formatPeriodo(result.version_datos)}
          </p>
          <MoneyDisplay amount={result.haber_inicial} className="inicio-valor-facial" />
        </section>
      )}
      <div className="inicio-continuar-acciones">
        {result ? (
          <ShellLink to="/haber-inicial" className="inicio-primario is-on-ink">
            Ver resultado <ArrowRight aria-hidden="true" size={16} />
          </ShellLink>
        ) : (
          <ShellLink to="/caso" className="inicio-primario is-on-ink">
            {abierto ? <>Seguir con «{abierto.nombre}» <ArrowRight aria-hidden="true" size={16} /></> : <><Plus aria-hidden="true" size={18} /> Cargar un caso</>}
          </ShellLink>
        )}
        <ShellLink to="/derecho" className="inicio-secundario is-on-ink">
          <ShieldCheck aria-hidden="true" size={17} />
          <span>Verificar derecho</span>
        </ShellLink>
        <ShellLink to="/caso" state={{ importar: true }} className="inicio-secundario is-on-ink">
          <FileSpreadsheet aria-hidden="true" size={17} />
          <span>Importar historia<span className="inicio-complemento"> laboral</span></span>
        </ShellLink>
      </div>
    </div>
  )
}

/** Un archivo muy roto puede traer cientos de rechazos: con los primeros alcanza para saber qué revisar. */
const RECHAZOS_A_LA_VISTA = 5

function OpenSavedRequest({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  const navigate = useNavigate()
  const empezarCaso = useEmpezarCaso()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rechazados, setRechazados] = useState<{ archivo: string; datos: DatoRechazado[] }>()

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setRechazados(undefined)
    let body: unknown
    try {
      body = JSON.parse(await readText(file))
    } catch {
      setError(`«${file.name}» no es un JSON válido.`)
      return
    }
    if (!looksLikeRequest(body)) {
      setError(`«${file.name}» no parece una solicitud de haber inicial descargada desde Iusia.`)
      return
    }
    setBusy(true)
    try {
      const response = await calculateInitial(body, false)
      const calculation = 'calculation' in response ? response.calculation : undefined
      if (!calculation) {
        const apiError = 'error' in response ? response.error : undefined
        // Aparte, para no sumarlo a lo primero que carga la aplicación.
        const { datosRechazados, mensajeLegible } = await import('../../lib/erroresDelMotor')
        const datos = datosRechazados(apiError)
        if (datos.length > 0) setRechazados({ archivo: file.name, datos })
        else setError(apiError ? mensajeLegible(apiError.mensaje) : 'El motor no pudo calcular esa solicitud.')
        return
      }
      // El archivo es otro caso: antes su resultado quedaba dentro del que estaba abierto (E1-07).
      if (!(await empezarCaso())) return
      onCalculated(calculation)
      showToast(`Solicitud abierta: ${file.name}`)
      navigateWithTransition((to) => void navigate(to), '/inicio', '/haber-inicial')
    } catch {
      setError('No pudimos comunicarnos con el servidor de cálculo. Volvé a elegir el archivo en un momento.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="inicio-abrir" onClick={() => input.current?.click()} disabled={busy}>
        <FileJson aria-hidden="true" size={17} strokeWidth={1.75} />
        <span>Abrir solicitud<span className="inicio-complemento"> guardada</span></span>
      </button>
      <input ref={input} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => void open(event)} />
      {busy && <CalculatingState label="Calculando la solicitud…" />}
      {error && <p role="alert" className="callout-banner is-danger m-0 basis-full">{error}</p>}
      {rechazados && (
        <div role="alert" className="callout-banner is-danger m-0 grid basis-full gap-1.5">
          <p className="m-0">
            El motor no aceptó {rechazados.datos.length === 1 ? 'un dato' : `${rechazados.datos.length} datos`} de «{rechazados.archivo}».
            {' '}{rechazados.datos.length === 1 ? 'Corregilo' : 'Corregilos'} en el archivo y volvé a abrirlo.
          </p>
          <ul className="rechazos">
            {rechazados.datos.slice(0, RECHAZOS_A_LA_VISTA).map(({ campo, nombre, problema }) => (
              <li key={campo}><span><strong>{nombre}</strong>: {problema}</span></li>
            ))}
          </ul>
          {rechazados.datos.length > RECHAZOS_A_LA_VISTA && <p className="m-0">Y {rechazados.datos.length - RECHAZOS_A_LA_VISTA} más.</p>}
        </div>
      )}
    </>
  )
}

const fechaLarga = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** «Sábado 5 de diciembre de 2026»: la fecha del día, como encabeza un escrito. */
function Hoy() {
  const [hoy] = useState(() => new Date())
  const texto = fechaLarga.format(hoy)
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  return <p className="inicio-fecha"><CalendarDays aria-hidden="true" size={15} /><time dateTime={iso}>{texto}</time></p>
}

export function InicioPage({
  calculation,
  onCalculated,
}: {
  calculation?: InitialCalculation
  onCalculated: (calculation: InitialCalculation) => void
}) {
  const primeraVez = usePrimeraVez('inicio-portico')
  return (
    <div className="inicio">
      <header className="inicio-portico" data-entra={primeraVez || undefined}>
        <div className="inicio-portico-texto">
          <div className="inicio-hoy"><Hoy /><Suspense fallback={null}><ResumenDeAgenda /></Suspense></div>
          <h1 id="main-heading" tabIndex={-1} className="display-heading">¿Qué caso trabajamos <em>hoy?</em></h1>
          <ContinueCase calculation={calculation} />
        </div>
        <PorticoIlustracion />
      </header>

      <section aria-labelledby="inicio-empezar" className="inicio-atajos">
        <div className="inicio-atajos-cabeza">
          <h2 id="inicio-empezar" className="inicio-seccion-titulo">Empezar un trámite</h2>
          <OpenSavedRequest onCalculated={onCalculated} />
        </div>
        <ul role="list" className="atajos">
          {procedures.map(({ to, title, detail, icon: Icon, modulo, grabado }) => (
            <li key={to}>
              <ShellLink to={to} className="atajo" data-modulo={modulo}>
                <article className="atajo-contenido">
                  <Vineta grabado={grabado} className="atajo-vineta" />
                  <div className="atajo-cabeza">
                    <span className="atajo-icono"><Icon aria-hidden="true" size={21} strokeWidth={1.8} /></span>
                    <span className="atajo-flecha" aria-hidden="true"><ArrowUpRight size={17} strokeWidth={1.9} /></span>
                  </div>
                  <h3 className="atajo-titulo">{title}</h3>
                  <p className="atajo-detalle">{detail}</p>
                </article>
              </ShellLink>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="inicio-herramientas" className="inicio-herramientas">
        <h2 id="inicio-herramientas" className="inicio-seccion-titulo">Herramientas</h2>
        <ul role="list" className="herramientas-lista">
          {tools.map(({ to, state, title, detail, icon: Icon, modulo, grabado }) => (
            <li key={to}>
              <ShellLink to={to} state={state} className="inicio-herramienta" data-modulo={modulo}>
                <Vineta grabado={grabado} className="herramienta-vineta" />
                <Icon aria-hidden="true" size={23} strokeWidth={1.7} />
                <span>
                  <strong>{title}</strong>
                  <span className="atajo-detalle">{detail}</span>
                </span>
                <ArrowRight aria-hidden="true" size={16} />
              </ShellLink>
            </li>
          ))}
        </ul>
      </section>

      {/* Llegan después de la sesión: abajo no corren lo que ya se ve (CLS). */}
      <Suspense fallback={null}>
        <RecentCases />
      </Suspense>
    </div>
  )
}
