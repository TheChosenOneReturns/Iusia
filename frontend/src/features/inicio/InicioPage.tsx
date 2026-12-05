import { lazy, Suspense, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  ArrowRight,
  ChartNoAxesCombined,
  ChevronRight,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  HeartPulse,
  Users,
  WalletCards,
  Zap,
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
import { criteria } from '../caso/caseLabels'
import { PublishedAmounts } from '../caso/PublishedAmounts'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'
import { useCaseStore } from '../../lib/caso/caseStore'
import { Elenco } from '../../components/elenco/ElencoDiferido'

type Request = components['schemas']['HaberInicialSolicitud']

// Los casos recientes viajan aparte: Inicio está en el paquete principal y no carga el código de casos.
const RecentCases = lazy(() => import('../casos/RecentCases').then((m) => ({ default: m.RecentCases })))

/** Los trámites, cada uno con su denominación de color (DESIGN.md §5.6). Una línea por trámite: el resto está en su pantalla. */
const procedures: { to: string; title: string; detail: string; icon: LucideIcon; modulo: Modulo }[] = [
  { to: '/calculo-rapido', title: 'Cálculo rápido', detail: 'Un haber simulado en un minuto, con el promedio ya actualizado.', icon: Zap, modulo: 'rapido' },
  { to: '/caso', title: 'Haber inicial', detail: 'Jubilación ordinaria, PUAM y regímenes especiales o diferenciales.', icon: WalletCards, modulo: 'haber' },
  { to: '/retiro-invalidez', title: 'Retiro por invalidez', detail: 'Ingreso base de 60 meses y porcentaje según el aportante.', icon: HeartPulse, modulo: 'retiro' },
  { to: '/pension', title: 'Pensión por fallecimiento', detail: 'Reparto entre cónyuge, conviviente e hijos.', icon: Users, modulo: 'pension' },
  { to: '/movilidad', title: 'Movilidad', detail: 'El haber mes a mes, con la ley vigente o los tramos de un fallo.', icon: ChartNoAxesCombined, modulo: 'movilidad' },
  { to: '/liquidacion', title: 'Liquidación de sentencia', detail: 'Diferencias, intereses y prescripción mes a mes.', icon: FileCheck2, modulo: 'liquidacion' },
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

/** Primer uso: recorre el expediente con el caso ficticio del contrato (DESIGN.md §3.8). */
function TryExample({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  const navigate = useNavigate()
  const store = useCaseStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function tryExample() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      // El ejemplo y la carga del wizard viajan en el chunk del cálculo rápido, no en el paquete principal.
      const { exampleRequest, loadIntoWizard } = await import('./quickCase')
      const response = await calculateInitial(exampleRequest, false)
      if (!('calculation' in response) || !response.calculation) {
        setError(('error' in response && response.error?.mensaje) || 'El motor no pudo calcular el caso de ejemplo.')
        return
      }
      loadIntoWizard(store, exampleRequest)
      onCalculated(response.calculation)
      showToast('Caso de ejemplo ficticio: los datos no son de una persona real.')
      navigateWithTransition((to) => void navigate(to), '/inicio', '/haber-inicial')
    } catch {
      setError('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="inicio-secundario is-on-ink" onClick={() => void tryExample()} aria-disabled={busy}>
        {busy ? 'Calculando el ejemplo…' : 'Probar con un caso de ejemplo'}
      </button>
      {busy && <CalculatingState label="Calculando el caso de ejemplo" />}
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
    </>
  )
}

/** El primer bloque del héroe: retomar el último haber o empezar (DESIGN.md §3.3). Va sobre la tinta. */
function ContinueCase({ calculation, onCalculated }: { calculation?: InitialCalculation; onCalculated: (calculation: InitialCalculation) => void }) {
  if (!calculation) {
    return (
      <section aria-labelledby="inicio-continuar" className="inicio-continuar is-empty">
        <div className="grid gap-1">
          <h2 id="inicio-continuar" className="inicio-continuar-titulo">Todavía no calculaste un caso en esta sesión</h2>
          <p className="m-0 prose-measure">
            Cargá los datos del afiliado, sus servicios y remuneraciones, o probá el recorrido con un caso ficticio.
          </p>
        </div>
        <div className="inicio-continuar-acciones">
          <ShellLink to="/caso" className="inicio-primario is-on-ink">
            Cargar un caso <ArrowRight aria-hidden="true" size={16} />
          </ShellLink>
          <TryExample onCalculated={onCalculated} />
        </div>
      </section>
    )
  }

  const { result, criterion } = calculation
  return (
    <section aria-labelledby="inicio-continuar" className="inicio-continuar">
      <div className="grid gap-1">
        <h2 id="inicio-continuar" className="inicio-continuar-titulo">Continuar donde dejaste</h2>
        <p className="m-0">
          Haber inicial · alta <time dateTime={result.periodo_alta} className="tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
          {' · '}{criterion ? criteria[criterion] : 'Modo simulación'} · datos de {formatPeriodo(result.version_datos)}
        </p>
      </div>
      <div className="inicio-continuar-monto">
        <span className="inicio-continuar-etiqueta">Haber inicial</span>
        <MoneyDisplay amount={result.haber_inicial} className="inicio-valor-facial" />
      </div>
      <div className="inicio-continuar-acciones">
        <ShellLink to="/haber-inicial" className="inicio-primario is-on-ink">
          Ver resultado <ArrowRight aria-hidden="true" size={16} />
        </ShellLink>
      </div>
    </section>
  )
}

function OpenSavedRequest({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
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
        setError(apiError?.mensaje ?? 'El motor no pudo calcular esa solicitud.')
        return
      }
      onCalculated(calculation)
      showToast(`Solicitud abierta: ${file.name}`)
      navigateWithTransition((to) => void navigate(to), '/inicio', '/haber-inicial')
    } catch {
      setError('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-2">
      <button type="button" className="inicio-opcion" onClick={() => input.current?.click()} disabled={busy}>
        <span className="surface-icon"><FileJson aria-hidden="true" size={18} strokeWidth={1.75} /></span>
        <span className="grid gap-0.5 text-start">
          <span className="font-semibold text-slate-900">Abrir una solicitud guardada</span>
          <span className="text-xs text-slate-600">El JSON que descargaste en la revisión del caso. Se calcula al abrirlo.</span>
        </span>
        <ChevronRight aria-hidden="true" size={16} className="ms-auto shrink-0 text-slate-500" />
      </button>
      <input ref={input} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => void open(event)} />
      {busy && <CalculatingState label="Calculando la solicitud…" />}
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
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
  return (
    <div className="grid min-w-0 gap-7">
      <header className="inicio-hero">
        <div className="inicio-hero-texto">
          <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">¿Qué caso trabajamos hoy?</h1>
          <ContinueCase calculation={calculation} onCalculated={onCalculated} />
        </div>
        <Elenco alto={176} className="inicio-elenco" />
      </header>

      <section aria-labelledby="inicio-empezar" className="grid gap-3">
        <h2 id="inicio-empezar" className="inicio-seccion-titulo">Empezar un trámite</h2>
        <ul role="list" className="denominaciones">
          {procedures.map(({ to, title, detail, icon: Icon, modulo }) => (
            <li key={to}>
              <ShellLink to={to} className="denominacion" data-modulo={modulo}>
                <span className="denominacion-icono"><Icon aria-hidden="true" size={20} strokeWidth={1.75} /></span>
                <span className="grid gap-0.5">
                  <span className="denominacion-titulo">{title}</span>
                  <span className="denominacion-detalle">{detail}</span>
                </span>
              </ShellLink>
            </li>
          ))}
        </ul>
      </section>

      <div className="inicio-grid">
        <section aria-labelledby="inicio-datos" className="surface grid content-start gap-3 p-4 sm:p-5">
          <h2 id="inicio-datos" className="surface-heading m-0">Con datos que ya tenés</h2>
          <OpenSavedRequest onCalculated={onCalculated} />
          <ShellLink to="/caso" className="inicio-opcion">
            <span className="surface-icon"><FileSpreadsheet aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <span className="grid gap-0.5">
              <span className="font-semibold text-slate-900">Importar Historia Laboral</span>
              <span className="text-xs text-slate-600">Desde un PDF o fotos de ANSES, o tus CSV de servicios y remuneraciones.</span>
            </span>
            <ChevronRight aria-hidden="true" size={16} className="ms-auto shrink-0 text-slate-500" />
          </ShellLink>
        </section>

        <PublishedAmounts compact />
      </div>

      {/* Al pie: llega después de la sesión y no corre lo que ya se ve (CLS). */}
      <Suspense fallback={null}>
        <RecentCases />
      </Suspense>
    </div>
  )
}
