import { useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  ArrowRight,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  HeartPulse,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { components } from '../../api/schema'
import { ShellLink } from '../../components/layout/ShellLink'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { criteria } from '../caso/caseLabels'
import { PublishedAmounts } from '../caso/PublishedAmounts'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'
import { useCaseStore } from '../../lib/caso/caseStore'
import { QuickCalculation } from './QuickCalculation'
import { Elenco } from '../../components/elenco/ElencoDiferido'

type Request = components['schemas']['HaberInicialSolicitud']

const procedures: { to: string; title: string; detail: string; icon: LucideIcon }[] = [
  { to: '/caso', title: 'Haber inicial', detail: 'Jubilación ordinaria, PUAM y regímenes especiales o diferenciales.', icon: ClipboardList },
  { to: '/retiro-invalidez', title: 'Retiro por invalidez', detail: 'Ingreso base de los últimos 60 meses y porcentaje según el aportante.', icon: HeartPulse },
  { to: '/pension', title: 'Pensión por fallecimiento', detail: 'Reparto entre cónyuge, conviviente e hijos.', icon: Users },
  { to: '/movilidad', title: 'Movilidad', detail: 'Evolución del haber con la ley vigente o los tramos de una sentencia.', icon: ChartNoAxesCombined },
  { to: '/liquidacion', title: 'Liquidación de sentencia', detail: 'Diferencias, intereses y prescripción mes a mes.', icon: FileCheck2 },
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
      <button type="button" className="inicio-secundario" onClick={() => void tryExample()} aria-disabled={busy}>
        {busy ? 'Calculando el ejemplo…' : 'Probar con un caso de ejemplo'}
      </button>
      {busy && <CalculatingState label="Calculando el caso de ejemplo" />}
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
    </>
  )
}

function ContinueCase({ calculation, onCalculated }: { calculation?: InitialCalculation; onCalculated: (calculation: InitialCalculation) => void }) {
  if (!calculation) {
    return (
      <section aria-labelledby="inicio-continuar" className="surface inicio-continuar is-empty">
        <StateIllustration name="expediente-vacio" size={112} />
        <div className="grid gap-1.5">
          <h2 id="inicio-continuar" className="surface-heading m-0">Todavía no calculaste un caso en esta sesión</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Cargá los datos del afiliado, sus servicios y remuneraciones, o abrí una solicitud que guardaste antes.
          </p>
        </div>
        <div className="inicio-continuar-acciones flex flex-wrap items-center gap-2">
          <ShellLink to="/caso" className="inicio-primario">
            Cargar un caso <ArrowRight aria-hidden="true" size={16} />
          </ShellLink>
          <TryExample onCalculated={onCalculated} />
        </div>
      </section>
    )
  }

  const { result, criterion } = calculation
  return (
    <section aria-labelledby="inicio-continuar" className="surface inicio-continuar">
      <div className="grid gap-1">
        <h2 id="inicio-continuar" className="m-0 text-sm font-semibold text-slate-600">Continuar donde dejaste</h2>
        <p className="m-0 text-lg font-semibold text-slate-950">
          Haber inicial · alta <time dateTime={result.periodo_alta} className="tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
        </p>
        <p className="m-0 text-sm text-slate-700">
          {criterion ? criteria[criterion] : 'Modo simulación'} · datos de {formatPeriodo(result.version_datos)}
        </p>
      </div>
      <div className="inicio-continuar-monto">
        <span className="text-xs font-medium text-slate-600">Haber inicial</span>
        <MoneyDisplay amount={result.haber_inicial} className="text-2xl" />
      </div>
      <ShellLink to="/haber-inicial" className="inicio-primario">
        Ver resultado <ArrowRight aria-hidden="true" size={16} />
      </ShellLink>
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
    <div className="grid min-w-0 gap-6">
      <header className="inicio-hero">
        <div className="inicio-hero-texto">
          <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">¿Qué caso trabajamos hoy?</h1>
          <p className="m-0 prose-measure">
            Retomá el último cálculo, empezá un trámite nuevo o abrí una solicitud que ya tenías.
          </p>
        </div>
        <Elenco alto={176} className="inicio-elenco" />
      </header>

      <div className="inicio-grid">
        <div className="grid min-w-0 content-start gap-6">
          <ContinueCase calculation={calculation} onCalculated={onCalculated} />

          <section className="surface p-4 sm:p-6">
            <QuickCalculation onCalculated={onCalculated} />
          </section>

          <section aria-labelledby="inicio-empezar" className="surface grid gap-3 p-4 sm:p-6">
            <h2 id="inicio-empezar" className="surface-heading m-0">Empezar un trámite</h2>
            <ul role="list" className="m-0 grid gap-2 p-0">
              {procedures.map(({ to, title, detail, icon: Icon }) => (
                <li key={to}>
                  <ShellLink to={to} className="inicio-opcion">
                    <span className="surface-icon"><Icon aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                    <span className="grid gap-0.5">
                      <span className="font-semibold text-slate-900">{title}</span>
                      <span className="text-xs text-slate-600">{detail}</span>
                    </span>
                    <ChevronRight aria-hidden="true" size={16} className="ms-auto shrink-0 text-slate-500" />
                  </ShellLink>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <section aria-labelledby="inicio-datos" className="surface grid gap-3 p-4 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="surface-icon"><FolderOpen aria-hidden="true" size={18} strokeWidth={1.75} /></span>
              <h2 id="inicio-datos" className="surface-heading m-0">Con datos que ya tenés</h2>
            </div>
            <OpenSavedRequest onCalculated={onCalculated} />
            <ShellLink to="/caso" className="inicio-opcion">
              <span className="surface-icon"><FileSpreadsheet aria-hidden="true" size={18} strokeWidth={1.75} /></span>
              <span className="grid gap-0.5">
                <span className="font-semibold text-slate-900">Importar Historia Laboral</span>
                <span className="text-xs text-slate-600">Desde un PDF o fotos de ANSES. También podés cargar tus CSV de servicios y remuneraciones.</span>
              </span>
              <ChevronRight aria-hidden="true" size={16} className="ms-auto shrink-0 text-slate-500" />
            </ShellLink>
          </section>

          <PublishedAmounts />
        </div>
      </div>
    </div>
  )
}
