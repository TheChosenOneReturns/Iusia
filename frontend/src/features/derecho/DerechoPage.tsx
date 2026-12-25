import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import '../../styles/carga.css'
import '../../styles/derecho.css'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ExternalLink,
  Gavel,
  ListChecks,
  Plus,
  Route,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { z, type ZodIssue } from 'zod'
import { apiClient, apiEnv } from '../../api/client'
import { useDataVersion } from '../../api/useDataVersion'
import type { components } from '../../api/schema'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { FormSteps } from '../../components/ui/FormSteps'
import { PageHeader } from '../../components/ui/PageHeader'
import { Marcado } from '../../components/ui/Marcado'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { useCaseField, useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import { firstStepWithErrors } from '../../lib/formSteps'
import { contractDate, optionalNonNegativeMoney } from '../../lib/contractFields'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatIsoDate } from '../../lib/format'
import { navigateWithTransition } from '../../lib/viewTransition'
import { CondicionesVia } from './CondicionesVia'
import { altaDespuesDe } from './estimacion'
import { EstimacionDelHaber } from './EstimacionDelHaber'
import { estadoVia, requisitosDeVia } from './evaluacionVia'
import { ReferenciaPuam } from './ReferenciaPuam'
import { EscudoDerechoSvg } from './EscudoDerechoSvg'
import { CaseInput, CaseSelect, FoldedField, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { NuevoCaso } from '../caso/NuevoCaso'
import {
  benefits,
  normalizeServiceMoratoria,
  serviceSchema,
  servicesSchema,
  serviceTypes,
  type CaseDetails,
  type PayInput,
  type ServiceInput,
} from '../caso/caseDraft'
import { moratoriumRegimes } from '../caso/caseLabels'
import { DifferentialSection } from '../caso/DifferentialSection'
import { HistoryDocumentInput } from '../caso/HistoryDocumentInput'
import { CertificadoServicios, FuenteServicio, type CotejoServicios } from '../caso/CertificadoServicios'
import { SicamServicios } from '../caso/SicamServicios'
import { conOrigen, resolverCertificado, siguienteDocumento } from '../caso/certificados'
import { importServiceRows } from '../caso/historyCsv'
import { differentialNote } from '../caso/differentialDraft'
import { ServiceClassField } from '../caso/ServiceClassField'
import { ServiceFundField } from '../caso/ServiceFundField'
import { useDifferentialDraft } from '../caso/useDifferentialDraft'
import { OtherBenefitsField } from '../garantias/OtherBenefitsField'
import { HaberModulo } from '../haber-inicial/HaberModulo'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type DerechoSolicitud = components['schemas']['DerechoSolicitud']
type DerechoResultado = components['schemas']['DerechoResultado']
type AlternativaDerecho = components['schemas']['AlternativaDerecho']
type Row<T> = T & { id: number }

const emptyDetails: CaseDetails = {
  periodo_alta: '',
  fecha_cese: '',
  prestacion: 'jubilacion_ordinaria',
  criterio_actualizacion: 'oficial',
  afiliado: { sexo: '', fecha_nacimiento: '' },
}

const sexOptions = { mujer: 'Mujer', varon: 'Varón' }
const viaLabels: Record<DerechoResultado['via_acceso'], string> = {
  aportes: 'Con aportes efectivos',
  computo_por_hijos: 'Con aportes + años por hijos',
  moratoria: 'Con moratoria regularizada',
  sin_requisitos: 'Sin requisitos completos',
}
const careFields = {
  nacidos: 'Hijos nacidos con vida',
  adoptados: 'Hijos adoptados',
  con_discapacidad: 'Hijos con discapacidad',
  con_auh: 'Hijos con AUH',
} as const
const altNames: Record<AlternativaDerecho['prestacion'], string> = {
  jubilacion_ordinaria: 'Jubilación ordinaria',
  edad_avanzada: 'Prestación por edad avanzada',
  puam: 'Pensión Universal para el Adulto Mayor (PUAM)',
}

const childCount = z.string()
  .regex(/^\d+$/, 'Ingresá un número entero mayor o igual a cero.')
  .transform(Number).pipe(z.number().int().safe())
  .or(z.literal('').transform(() => undefined))

const rightSchema = z.object({
  fecha_evaluacion: contractDate,
  prestacion: z.enum(['jubilacion_ordinaria', 'edad_avanzada', 'jubilacion_ley_27675']),
  afiliado: z.object({
    sexo: z.string().pipe(z.enum(['mujer', 'varon'], { message: 'Elegí el dato que figura en el caso.' })),
    fecha_nacimiento: contractDate,
    hijos: z.object({
      nacidos: childCount,
      adoptados: childCount,
      con_discapacidad: childCount,
      con_auh: childCount,
    }).optional(),
  }),
  otras_prestaciones: optionalNonNegativeMoney,
  fecha_diagnostico: contractDate.optional(),
}).refine(
  ({ afiliado, fecha_evaluacion }) => afiliado.fecha_nacimiento < fecha_evaluacion,
  { path: ['fecha_evaluacion'], message: 'La fecha de evaluación debe ser posterior al nacimiento.' },
).superRefine(({ prestacion, afiliado, fecha_evaluacion, fecha_diagnostico }, context) => {
  if (prestacion !== 'jubilacion_ley_27675') return
  const issue = (message: string) => context.addIssue({ code: 'custom', path: ['fecha_diagnostico'], message })
  if (!fecha_diagnostico) issue('Ingresá la fecha del diagnóstico.')
  else if (fecha_diagnostico < afiliado.fecha_nacimiento) issue('El diagnóstico no puede ser anterior al nacimiento.')
  else if (fecha_diagnostico > fecha_evaluacion) issue('El diagnóstico no puede ser posterior a la evaluación.')
})

const servicesListSchema = z.object({
  servicios: z.array(serviceSchema),
})

const hoyIso = () => new Date().toISOString().slice(0, 10)
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`

function formatEdadExigida(valor: string) {
  const clean = valor.endsWith('.00') ? valor.slice(0, -3) : valor.replace(/0+$/, '').replace(/\.$/, '')
  return clean.replace('.', ',')
}

function careSummary(hijos?: Partial<Record<keyof typeof careFields, string>>) {
  const total = Object.values(hijos ?? {}).reduce((sum, value) => sum + (/^\d+$/.test(value ?? '') ? Number(value) : 0), 0)
  return total === 0 ? 'Sin hijos declarados' : total === 1 ? '1 hijo declarado' : `${total} hijos declarados`
}

function lecturaDerecho(result: DerechoResultado) {
  const cumple = result.estado_derecho === 'cumple' && result.tiene_derecho && result.cumple_prestacion
    && result.requisitos.length > 0 && result.requisitos.every((item) => item.cumple)
  const alternativa = result.estado_derecho === 'solo_alternativa' && !result.cumple_prestacion
    ? result.alternativas.find((via) => via.prestacion === result.via_recomendada && estadoVia(via) !== 'no_cumple')
    : undefined
  // `a_confirmar` (T-145) dice que la vía es posible y no acreditada; un resultado guardado antes no lo trae.
  const pendiente = alternativa && (Boolean(result.a_confirmar?.length) || estadoVia(alternativa) === 'pendiente')
  const prestacion = benefits[result.prestacion].toLowerCase()
  if (cumple) return {
    estado: 'cumple' as const, titulo: `Cumple los requisitos evaluados para ${prestacion}`,
    detalle: 'El resultado se basa en los datos declarados. La acreditación de los servicios y el otorgamiento corresponden al organismo previsional.',
  }
  if (alternativa) return {
    estado: 'solo_alternativa' as const,
    titulo: `${altNames[alternativa.prestacion]} ${pendiente ? 'a confirmar' : 'para evaluar'}`,
    detalle: `La vía solicitada (${prestacion}) no reúne los requisitos evaluados. ${pendiente ? 'Falta verificar las condiciones indicadas en Otras vías. La consulta no confirma el otorgamiento.' : 'Podés revisar los requisitos de la alternativa antes de simular el haber.'}`,
    alternativa,
  }
  return {
    estado: 'sin_derecho' as const,
    titulo: `Revisá los requisitos de ${prestacion}`,
    detalle: result.estado_derecho === 'sin_derecho'
      ? 'Con los datos ingresados no se acreditan todos los requisitos a esta fecha. Revisá el detalle antes de descartar otras vías.'
      : 'La respuesta no permite confirmar una vía. Revisá los datos y volvé a evaluar.',
  }
}

/** La vía jubilatoria que se cumple, para calcular su haber. La PUAM no: tiene un importe fijo y condiciones propias. */
function viaParaElHaber(result: DerechoResultado) {
  const { estado, alternativa } = lecturaDerecho(result)
  if (estado === 'cumple') return result.prestacion
  const via = alternativa?.prestacion
  return via === 'edad_avanzada' || via === 'jubilacion_ordinaria' ? via : undefined
}

function DerechoVerdict({
  result,
  onGoToHaber,
  onGoToMoratoria,
  onRevisarPuam,
}: {
  result: DerechoResultado
  onGoToHaber: (via?: 'edad_avanzada' | 'jubilacion_ordinaria') => void
  onGoToMoratoria: () => void
  onRevisarPuam: () => void
}) {
  const { estado, titulo, detalle, alternativa } = lecturaDerecho(result)
  const revisarPuam = alternativa?.prestacion === 'puam'
  const cumple = estado === 'cumple'
  const variant = cumple ? 'is-cumple' : alternativa ? 'is-alternativa' : 'is-sin-derecho'
  const simular = cumple ? undefined : viaParaElHaber(result) as 'edad_avanzada' | 'jubilacion_ordinaria' | undefined

  return (
    <section className={`surface derecho-veredicto ${variant}`} aria-labelledby="derecho-veredicto-titulo">
      <div className="derecho-veredicto-grid">
        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={cumple ? 'positive' : 'warning'} icon={cumple ? CheckCircle2 : ShieldAlert}>
                {cumple ? 'Cumple lo evaluado' : alternativa ? 'Posible alternativa' : 'Requiere revisión'}
              </StatusPill>
              <StatusPill tone="ink">{benefits[result.prestacion]}</StatusPill>
              {!alternativa && <StatusPill tone="ink">{viaLabels[result.via_acceso]}</StatusPill>}
            </div>
            <span className="text-xs font-medium text-white/80 tabular-amount">
              Evaluado al {formatIsoDate(result.fecha_evaluacion)}
            </span>
          </div>

          <div className="grid gap-1.5">
            <h2 id="derecho-veredicto-titulo" className="m-0 font-serif text-xl font-normal text-white sm:text-2xl">
              {cumple ? <Marcado clave="derecho" espera={600}>{titulo}</Marcado> : titulo}
            </h2>
            <p className="m-0 text-sm text-white/90">{detalle}</p>
          </div>

          {apiEnv.mode === 'backend' && <div className="derecho-acciones no-print">
            {revisarPuam && (
              <button type="button" className="verdict-next-link is-principal" onClick={onRevisarPuam}>
                Revisar condiciones de la PUAM <ChevronDown aria-hidden="true" size={16} />
              </button>
            )}
            {cumple && (
              <button type="button" className="verdict-next-link is-principal" onClick={() => onGoToHaber()}>
                Calcular primer haber con estos datos <ArrowRight aria-hidden="true" size={16} />
              </button>
            )}
            {simular && (
              <button type="button" className="verdict-next-link" onClick={() => onGoToHaber(simular)}>
                Simular {altNames[simular].toLowerCase()} <ArrowRight aria-hidden="true" size={15} />
              </button>
            )}
            {!cumple && result.puede_analizar_moratoria && (
              <button type="button" className="verdict-next-link" onClick={onGoToMoratoria}>
                <CalendarClock aria-hidden="true" size={15} /> Analizar moratoria con estos datos
              </button>
            )}
          </div>}
        </div>

        <EscudoDerechoSvg variant="veredicto" estado={estado} className="no-print justify-self-center" />
      </div>
    </section>
  )
}

function DerechoKpis({ result }: { result: DerechoResultado }) {
  const edadNum = Number(result.edad_exigida)
  const edadPct = edadNum > 0 ? Math.min(100, Math.round((result.edad_actual / edadNum) * 100)) : 100
  const srv = result.servicios
  const totalExigido = srv.anios_exigidos || 1
  const pctAportes = Math.min(100, Math.round((srv.anios_con_aportes / totalExigido) * 100))
  const pctCreditos = Math.min(
    100 - pctAportes,
    Math.round(((srv.anios_por_hijos + srv.anios_por_exceso_edad) / totalExigido) * 100),
  )

  return (
    <div className="derecho-kpis">
      <article className="surface grid gap-3 p-4 sm:p-5" aria-label="Evaluación de edad">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="surface-icon" aria-hidden="true"><UserRound size={17} strokeWidth={1.8} /></span>
            <h3 className="m-0 text-sm font-bold text-slate-900">Edad al evaluar</h3>
          </div>
          <StatusPill tone={result.anios_faltantes_edad === 0 ? 'positive' : 'danger'}>
            {result.anios_faltantes_edad === 0 ? 'Cumple edad' : `Faltan ${plural(result.anios_faltantes_edad, 'año', 'años')}`}
          </StatusPill>
        </div>

        <div className="flex items-baseline gap-2">
          <strong className="font-serif text-3xl font-normal text-slate-950 tabular-amount">
            {result.edad_actual} años
          </strong>
          <span className="text-sm text-slate-600 tabular-amount">
            de {formatEdadExigida(result.edad_exigida)} exigidos
          </span>
        </div>

        <div className="derecho-barra" role="img" aria-label={`Edad cubierta: ${edadPct} %`}>
          <span
            className={result.anios_faltantes_edad === 0 ? 'derecho-barra-ok' : 'derecho-barra-falta'}
            style={{ width: `${edadPct}%` }}
          />
        </div>

        <p className="m-0 text-xs text-slate-700">
          {result.fecha_cumple_edad
            ? <>Cumple la edad exigida el <strong className="tabular-amount">{formatIsoDate(result.fecha_cumple_edad)}</strong>.</>
            : 'Alcanza la edad requerida a la fecha evaluada.'}
        </p>
      </article>

      <article className="surface grid gap-3 p-4 sm:p-5" aria-label="Evaluación de servicios">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="surface-icon" aria-hidden="true"><Briefcase size={17} strokeWidth={1.8} /></span>
            <h3 className="m-0 text-sm font-bold text-slate-900">Servicios computados</h3>
          </div>
          <StatusPill tone={srv.anios_faltantes === 0 ? 'positive' : 'danger'}>
            {srv.anios_faltantes === 0 ? 'Cumple servicios' : `Faltan ${plural(srv.meses_faltantes, 'mes', 'meses')}`}
          </StatusPill>
        </div>

        <div className="flex items-baseline gap-2">
          <strong className="font-serif text-3xl font-normal text-slate-950 tabular-amount">
            {srv.anios_acreditados_total} años
          </strong>
          <span className="text-sm text-slate-600 tabular-amount">
            de {srv.anios_exigidos} exigidos · {plural(srv.meses_con_aportes, 'mes efectivo', 'meses efectivos')}
          </span>
        </div>

        <div className="derecho-barra" role="img" aria-label={`Servicios computados: ${pctAportes + pctCreditos} %`}>
          <span className="derecho-barra-ok" style={{ width: `${pctAportes}%` }} />
          {pctCreditos > 0 && <span className="derecho-barra-credito" style={{ width: `${pctCreditos}%` }} />}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 tabular-amount">
          <span>PC (antes de 07/1994): <strong>{srv.anios_pc}</strong></span>
          <span>PAP (desde 07/1994): <strong>{srv.anios_pap}</strong></span>
          {srv.anios_por_hijos > 0 && <span>Por hijos: <strong>+{srv.anios_por_hijos}</strong></span>}
          {srv.anios_por_exceso_edad > 0 && <span>Por exceso de edad: <strong>+{srv.anios_por_exceso_edad}</strong></span>}
        </div>
      </article>
    </div>
  )
}

function DerechoAlternativas({ alternativas, periodo }: { alternativas: AlternativaDerecho[]; periodo: string }) {
  if (!alternativas.length) {
    return (
      <p className="m-0 p-4 text-sm text-slate-600 sm:p-6">
        La evaluación no informa otras vías para este caso. Revisá el alcance del régimen antes de sacar conclusiones.
      </p>
    )
  }

  return (
    <div className="derecho-alt-grid items-start p-4 sm:p-6">
      {alternativas.map((alt) => {
        const estado = estadoVia(alt)
        const evaluada = estado === 'evaluada'
        const pendiente = estado === 'pendiente'
        return (
          <article key={alt.prestacion} id={`derecho-via-${alt.prestacion}`} aria-label={altNames[alt.prestacion]} tabIndex={-1} className="surface via-card grid scroll-mt-24 content-start gap-2.5 p-4" data-disponible={evaluada || undefined}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="m-0 text-sm font-bold text-slate-950">{altNames[alt.prestacion]}</h4>
              <StatusPill tone={evaluada ? 'positive' : pendiente ? 'warning' : 'prescribed'}
                icon={evaluada ? CheckCircle2 : pendiente ? Clock3 : XCircle}>
                {evaluada ? 'Cumple lo evaluado' : pendiente ? 'A confirmar' : 'Faltan requisitos'}
              </StatusPill>
            </div>
            <ul className="m-0 grid gap-1.5 ps-0 text-xs">
              {requisitosDeVia(alt).map((req) => (
                <li key={req.requisito} className="flex list-none items-start gap-2">
                  {req.cumple
                    ? <CheckCircle2 aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-positive" />
                    : <XCircle aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-danger" />}
                  <span>
                    <span className="sr-only">{req.cumple ? 'Cumple: ' : 'No cumple: '}</span>
                    <strong>{req.requisito}.</strong> {req.detalle}
                  </span>
                </li>
              ))}
            </ul>
            {alt.notas.length > 0 && (
              <ul className="m-0 grid list-disc gap-1 ps-4 text-xs text-slate-600">
                {alt.notas.map((nota) => <li key={nota}>{nota}</li>)}
              </ul>
            )}
            {pendiente && alt.prestacion === 'puam' && apiEnv.mode === 'backend' && (
              <ReferenciaPuam periodo={periodo} />
            )}
            <CondicionesVia via={alt} />
            {alt.prestacion !== 'puam' && <p className="m-0 text-xs text-slate-600">
              {alt.norma}
              {alt.fuente_url?.startsWith('https://') && (
                <> · <a href={alt.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                  Texto oficial <ExternalLink aria-hidden="true" size={11} />
                </a></>
              )}
            </p>}
          </article>
        )
      })}
    </div>
  )
}

/**
 * Evaluación previa del derecho a jubilarse (`/derecho`): verifica si la persona reúne edad,
 * aportes (incluyendo hijos y exceso de edad) y alternativas antes de calcular el primer haber.
 */
/** Primero la persona; después, sus trabajos. */
const deLaPersona = ['fecha_evaluacion', 'prestacion', 'afiliado', 'otras_prestaciones', 'fecha_diagnostico']
const pasoDelCampo = (campo: string) => deLaPersona.includes(campo.split('.', 1)[0]) ? 0 : 1

export function DerechoPage() {
  const navigate = useNavigate()
  const store = useCaseStore()
  const markStage = useMarkStage()
  const [caseDetails, setCaseDetails] = useCaseField<CaseDetails>('carga.datos', emptyDetails)
  const [services, setServices] = useCaseField<Row<ServiceInput>[]>('carga.servicios', [])
  const [payRows, setPayRows] = useCaseField<Row<PayInput>[]>('carga.remuneraciones', [])
  const [caseName, setCaseName] = useCaseField<string | undefined>('carga.nombre', undefined)
  const [, setWizardStep] = useCaseField('carga.paso', 0)
  const [, setSavedRequest] = useCaseField<unknown>('carga.solicitud', undefined)
  const [, setCaseMode] = useCaseField<'mensual' | 'simulacion'>('carga.modo', 'mensual')
  const ultimoMes = useDataVersion()
  const [fechaEval, setFechaEval] = useCaseField<string>('derecho.fecha', () => caseDetails.fecha_cese || hoyIso())
  const [guardado, setResultado] = useCaseField<DerechoResultado | undefined>('derecho.resultado', undefined)
  const [solicitud, setSolicitud] = useCaseField<DerechoSolicitud | undefined>('derecho.solicitud', undefined)
  // La prestación se comparte con la carga hasta que el caso sigue por otra vía: la consulta conserva la suya, así
  // al volver se ve como quedó (T-217).
  const [consultada, setConsultada] = useCaseField<CaseDetails['prestacion'] | undefined>('derecho.prestacion', undefined)
  const prestacion = consultada ?? caseDetails.prestacion
  const [servicesOpen, setServicesOpen] = useState<boolean | null>(null)
  const [busyImport, setBusyImport] = useState(false)
  const [paso, setPaso] = useCaseField('derecho.paso', 0)
  const tituloDelPaso = useRef<HTMLHeadingElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({
    requisitos: true,
    alternativas: true,
    trazabilidad: false,
  })
  const errorSummary = useRef<HTMLDivElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const [lastImport, setLastImport] = useState('')

  const differential = useDifferentialDraft({
    services,
    changeService: (index, change) => setServices((rows) => rows.map((row, pos) => (pos === index ? { ...row, ...change } : row))),
    proratesAll: prestacion === 'jubilacion_ordinaria',
  })

  const mutation = useMutation({
    mutationFn: (body: DerechoSolicitud) => apiClient.POST('/v1/derecho', { body }),
    gcTime: 0,
    onSuccess: ({ data }, body) => {
      if (!data || data.fecha_evaluacion !== body.fecha_evaluacion || data.prestacion !== body.prestacion) return
      setSolicitud(body)
      setResultado(data)
      markStage('derecho', '/derecho')
      setOpenModules({
        requisitos: lecturaDerecho(data).estado !== 'cumple',
        alternativas: data.alternativas.length > 0,
        trazabilidad: false,
      })
    },
  })

  const hasServiceErrors = Object.keys(errors).some((key) => key.startsWith('servicios.'))
  const showServicesList = servicesOpen ?? (services.length <= 2 || hasServiceErrors)
  const hasDifferential = services.some((row) => row.regimen_diferencial)

  function olvidarResultado() {
    setResultado(undefined)
    setSolicitud(undefined)
    store?.clearStages('derecho')
  }

  const cotejo: CotejoServicios = {
    filas: services,
    aplicar: (resolucion) => {
      const id = Math.max(-1, ...services.map((s) => s.id)) + 1
      setServices(resolverCertificado(services, resolucion, id))
      setServicesOpen(true)
      if (resolucion.accion !== 'conservar') {
        setSavedRequest(undefined)
        setWizardStep(1)
        mutation.reset()
        olvidarResultado()
        setErrors({})
      }
    },
  }

  function agregarSicam(filas: ServiceInput[], resumen: string) {
    if (filas.length === 0) return
    addServiceRows(filas, setServices)
    setServicesOpen(true)
    setLastImport(resumen)
    setSavedRequest(undefined)
    setWizardStep(1)
    mutation.reset()
    olvidarResultado()
    setErrors({})
  }

  function addServiceRows<T>(added: T[], set: (update: (rows: Row<T>[]) => Row<T>[]) => void) {
    set((rows) => {
      let next = Math.max(-1, ...rows.map(({ id }) => id)) + 1
      return [...rows, ...added.map((item) => ({ ...item, id: next++ }))]
    })
    return added.length
  }

  function changeDetails<K extends keyof CaseDetails>(key: K, value: CaseDetails[K]) {
    setCaseDetails((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function changeBenefit(prestacion: CaseDetails['prestacion']) {
    const keepsDiagnosis = prestacion === 'jubilacion_ley_27675'
    setConsultada(undefined)
    setCaseDetails((current) => ({
      ...current,
      prestacion,
      fecha_diagnostico: keepsDiagnosis ? current.fecha_diagnostico : undefined,
    }))
    setErrors((current) => {
      const next = { ...current }
      delete next.prestacion
      delete next.fecha_diagnostico
      return next
    })
  }

  function irAlPaso(nuevo: number) {
    setErrors({})
    setPaso(nuevo)
    requestAnimationFrame(() => {
      tituloDelPaso.current?.focus({ preventScroll: true })
      tituloDelPaso.current?.scrollIntoView?.({ block: 'nearest' })
    })
  }

  function showIssues(issues: ZodIssue[]) {
    const nuevos = erroresPorCampo(issues)
    setErrors(nuevos)
    setPaso(firstStepWithErrors(nuevos, pasoDelCampo))
    window.setTimeout(() => errorSummary.current?.focus(), 0)
  }

  function prepararConsulta(): { issues: ZodIssue[]; body?: DerechoSolicitud } {
    const parsedDetails = rightSchema.safeParse({
      fecha_evaluacion: fechaEval,
      prestacion,
      afiliado: caseDetails.afiliado,
      otras_prestaciones: caseDetails.otras_prestaciones,
      fecha_diagnostico: prestacion === 'jubilacion_ley_27675' ? caseDetails.fecha_diagnostico : undefined,
    })
    const useDiff = hasDifferential
    const normalizedServices = services.map((row): ServiceInput => {
      const clean: ServiceInput & { id?: number } = normalizeServiceMoratoria({ ...row })
      delete clean.id
      return clean
    })
    const parsedList = servicesListSchema.safeParse({ servicios: normalizedServices })
    const parsedDiff = useDiff
      ? servicesSchema.safeParse({ ...differential.payload(), servicios: normalizedServices })
      : null

    const issues: ZodIssue[] = [
      ...(parsedDetails.success ? [] : parsedDetails.error.issues),
      ...(parsedList.success ? [] : parsedList.error.issues),
      ...(useDiff ? differential.choiceIssues(caseDetails.afiliado.sexo) : []),
      ...(parsedDiff && !parsedDiff.success ? parsedDiff.error.issues : []),
      ...(useDiff ? differential.modalityIssues() : []),
    ]
    if (issues.length || !parsedDetails.success || !parsedList.success) return { issues }

    const { afiliado, fecha_evaluacion, prestacion: pedida, otras_prestaciones, fecha_diagnostico } = parsedDetails.data
    const { hijos, ...baseAfiliado } = afiliado
    const hayHijos = !hasDifferential && baseAfiliado.sexo === 'mujer' && hijos && Object.values(hijos).some((v) => v !== undefined)
    const diffData = parsedDiff?.success ? parsedDiff.data : undefined

    const body: DerechoSolicitud = {
      fecha_evaluacion,
      prestacion: pedida,
      afiliado: hayHijos ? { ...baseAfiliado, hijos } : baseAfiliado,
      servicios: parsedList.data.servicios,
      ...(otras_prestaciones !== undefined ? { otras_prestaciones } : {}),
      ...(fecha_diagnostico ? { fecha_diagnostico } : {}),
      ...(diffData?.actividad_diferencial ? { actividad_diferencial: diffData.actividad_diferencial } : {}),
      ...(diffData?.requisitos_diferenciales ? { requisitos_diferenciales: diffData.requisitos_diferenciales } : {}),
    }
    return { issues: [], body }
  }

  // La carga se comparte con otros módulos. Una respuesta tardía o de otra versión del caso
  // no debe habilitar acciones para los datos actuales, ni siquiera al reabrir el expediente.
  const pedida = JSON.stringify(prepararConsulta().body)
  const vigente = guardado && solicitud && guardado.fecha_evaluacion === solicitud.fecha_evaluacion
    && guardado.prestacion === solicitud.prestacion
    && JSON.stringify(solicitud) === pedida
  const resultado = vigente ? guardado : undefined
  const viaDelHaber = resultado && viaParaElHaber(resultado)
  const mesa = useMesa({
    resultado, claves: [pedida], calculando: mutation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(mutation.data?.error) || mutation.isError,
    recalcular: () => {
      const { body } = busyImport ? {} : prepararConsulta()
      if (body) mutation.mutate(body)
      return Boolean(body)
    },
  })
  const { automatico } = mesa
  const evaluando = mutation.isPending && !automatico
  useEffect(() => {
    // Si la evaluación se rehízo sola, el foco sigue en el dato que se está cambiando.
    if (!resultado || automatico) return
    resultRef.current?.focus({ preventScroll: true })
    resultRef.current?.scrollIntoView?.({ block: 'start' })
  }, [resultado, automatico])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending || busyImport) return
    const { body, issues } = prepararConsulta()
    // Sin trabajos cargados, el primer paso sigue con ellos. Si el caso ya los tiene, se evalúa desde acá.
    if (paso === 0 && services.length === 0) {
      const propios = issues.filter(({ path }) => pasoDelCampo(path.join('.')) === 0)
      if (propios.length > 0) showIssues(propios)
      else irAlPaso(1)
      return
    }
    if (!body) {
      showIssues(issues)
      return
    }
    setErrors({})
    olvidarResultado()
    mutation.mutate(body)
  }

  function goToHaber(overridePrestacion?: 'edad_avanzada' | 'jubilacion_ordinaria') {
    const nextPrestacion = overridePrestacion === 'jubilacion_ordinaria' || overridePrestacion === 'edad_avanzada'
      ? overridePrestacion
      : prestacion
    if (nextPrestacion !== prestacion) setConsultada(prestacion)
    setCaseDetails((current) => ({
      ...current,
      prestacion: nextPrestacion,
      fecha_cese: current.fecha_cese || fechaEval,
      periodo_alta: current.periodo_alta || altaDespuesDe(current.fecha_cese || fechaEval, ultimoMes),
      ...(nextPrestacion === 'jubilacion_ley_27675' && fechaEval ? { fecha_solicitud: fechaEval } : {}),
    }))
    setSavedRequest(undefined)
    // Al invalidar la solicitud primero hay que revisar la base, incluso si ya se importaron remuneraciones.
    setWizardStep(services.length > 0 ? 2 : 0)
    navigateWithTransition((to) => void navigate(to), '/derecho', '/caso')
  }

  function revisarPuam() {
    setOpenModules((current) => ({ ...current, alternativas: true }))
    requestAnimationFrame(() => {
      const via = document.getElementById('derecho-via-puam')
      via?.focus({ preventScroll: true })
      via?.scrollIntoView?.({ block: 'start' })
    })
  }

  function goToMoratoria() {
    setCaseDetails((current) => ({
      ...current,
      fecha_cese: current.fecha_cese || fechaEval,
    }))
    navigateWithTransition((to) => void navigate(to), '/derecho', '/moratoria')
  }

  const errorApi = mutation.data?.error
  const sinRespuesta = mutation.isError || (mutation.isSuccess && !guardado && !errorApi) || mutation.data?.response?.status === 404
  const toggleModule = (id: string) => setOpenModules((cur) => ({ ...cur, [id]: !cur[id] }))

  const servicesSummary = useMemo(() => {
    const conAportes = services.filter((s) => s.con_aportes).length
    return { conAportes, sinAportes: services.length - conAportes }
  }, [services])

  const datosListos = Boolean(fechaEval && caseDetails.afiliado.sexo && caseDetails.afiliado.fecha_nacimiento)

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={ShieldCheck} title="Derecho a jubilarse" vineta="escudo" actions={<NuevoCaso />}>
        Si ya cumple, qué le falta y qué otras vías tiene.
      </PageHeader>

      <Mesa mesa={mesa} id="derecho"
        datos={[
          { rotulo: 'Se evalúa al', valor: formatIsoDate(fechaEval) },
          { rotulo: 'Persona', valor: `${caseDetails.afiliado.sexo === 'mujer' ? 'Mujer' : 'Varón'}, nacimiento ${formatIsoDate(caseDetails.afiliado.fecha_nacimiento)}` },
          { rotulo: 'Trabajos', valor: String(services.length) },
          { rotulo: 'Prestación', valor: benefits[prestacion] },
        ]}
        lectura={resultado && { rotulo: benefits[resultado.prestacion], valor: { cumple: 'Cumple', solo_alternativa: 'Tiene otra vía', sin_derecho: 'Todavía no' }[lecturaDerecho(resultado).estado] }}
        formulario={<div className="grid min-w-0 gap-6">
      <div className="no-print grid min-w-0 gap-6">
      <h2 className="sr-only">Cargar los datos</h2>
      <HistoryDocumentInput
        existing={{ services, payments: payRows }}
        cotejo={cotejo}
        onSicam={agregarSicam}
        compacto={services.length > 0}
        resumen={lastImport}
        actual={{ nombre: caseName, cese: fechaEval || undefined }}
        onAdd={(importedServices, importedPayments, { sexo, nombre, cese }) => {
          if (importedServices.length > 0) addServiceRows(importedServices, setServices)
          if (importedPayments.length > 0) {
            addServiceRows(importedPayments, setPayRows)
            setCaseMode('mensual')
          }
          if (sexo) changeDetails('afiliado', { ...caseDetails.afiliado, sexo })
          if (cese) setFechaEval(cese)
          if (nombre) setCaseName(nombre)
          const resumen = [
            importedServices.length ? plural(importedServices.length, 'servicio', 'servicios') : '',
            importedPayments.length ? plural(importedPayments.length, 'remuneración', 'remuneraciones') : '',
          ].filter(Boolean).join(' y ')
          if (resumen) setLastImport(resumen)
        }}
      />
      </div>

      {payRows.length > 0 && (
        <p className="no-print m-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          Tenés <strong className="tabular-amount">{plural(payRows.length, 'remuneración cargada', 'remuneraciones cargadas')}</strong> para revisar antes de calcular el primer haber.
        </p>
      )}

      <form noValidate onSubmit={submit} className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" aria-label="Evaluación de derecho previsional">
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={errorSummary} title="Revisá estos campos antes de seguir" errors={errors} />
        )}

        <div className="derecho-cabecera-svg">
          <EscudoDerechoSvg
            variant="carga"
            estado={evaluando ? 'evaluando' : 'preparando'}
            datosListos={datosListos}
            serviciosCargados={services.length > 0}
          />
          <div className="grid min-w-0 gap-1.5">
            <h2 ref={tituloDelPaso} tabIndex={-1} className="m-0 scroll-mt-24 font-serif text-lg font-normal text-slate-950 outline-none">
              {paso === 0 ? 'La persona' : 'Sus trabajos'}
            </h2>
            {evaluando && <p className="m-0 text-xs text-slate-600">Verificando la edad, los años y las otras vías…</p>}
          </div>
        </div>
        <FormSteps label="Pasos de la evaluación" labels={['La persona', 'Sus trabajos']} current={paso} />

        {paso === 0 && <div className="paso-panel grid min-w-0 gap-5">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput
            id="derecho-fecha"
            label="Fecha de evaluación"
            type="date"
            required
            hint="Día al que se controlan edad y servicios (cese o consulta)."
            value={fechaEval}
            error={errors.fecha_evaluacion}
            onChange={(value) => {
              setFechaEval(value)
              setErrors((cur) => {
                const next = { ...cur }
                delete next.fecha_evaluacion
                return next
              })
            }}
          />
          <CaseSelect
            id="derecho-prestacion"
            label="Prestación a evaluar"
            required
            options={benefits}
            value={prestacion}
            onChange={changeBenefit}
          />
          <CaseSelect
            id="derecho-sexo"
            label="Sexo a efectos del régimen"
            required
            options={sexOptions}
            emptyLabel="Seleccioná una opción"
            value={caseDetails.afiliado.sexo}
            error={errors['afiliado.sexo']}
            onChange={(value) => changeDetails('afiliado', { ...caseDetails.afiliado, sexo: value })}
          />
          <CaseInput
            id="derecho-nacimiento"
            label="Fecha de nacimiento"
            type="date"
            required
            value={caseDetails.afiliado.fecha_nacimiento}
            error={errors['afiliado.fecha_nacimiento']}
            onChange={(value) => changeDetails('afiliado', { ...caseDetails.afiliado, fecha_nacimiento: value })}
          />
          {prestacion === 'jubilacion_ley_27675' && (
            <CaseInput
              id="derecho-diagnostico"
              label="Fecha de diagnóstico"
              type="date"
              required
              hint="La Ley 27.675 exige 10 años desde el diagnóstico."
              value={caseDetails.fecha_diagnostico ?? ''}
              error={errors.fecha_diagnostico}
              onChange={(value) => changeDetails('fecha_diagnostico', value || undefined)}
            />
          )}
        </div>

        {caseDetails.afiliado.sexo === 'mujer' && !hasDifferential && (
          <FoldedField
            title="Tareas de cuidado (hijos · Decreto 475/2021)"
            value={careSummary(caseDetails.afiliado.hijos)}
            open={Object.keys(errors).some((key) => key.startsWith('afiliado.hijos.')) || careSummary(caseDetails.afiliado.hijos) !== 'Sin hijos declarados'}
          >
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {(Object.keys(careFields) as (keyof typeof careFields)[]).map((field) => (
                <CaseInput
                  key={field}
                  id={`derecho-hijos-${field}`}
                  label={careFields[field]}
                  inputMode="numeric"
                  value={caseDetails.afiliado.hijos?.[field] ?? ''}
                  error={errors[`afiliado.hijos.${field}`]}
                  onChange={(value) => changeDetails('afiliado', {
                    ...caseDetails.afiliado,
                    hijos: {
                      nacidos: '',
                      adoptados: '',
                      con_discapacidad: '',
                      con_auh: '',
                      ...caseDetails.afiliado.hijos,
                      [field]: value,
                    },
                  })}
                />
              ))}
            </div>
          </FoldedField>
        )}

        <OtherBenefitsField consultaPuam
          value={caseDetails.otras_prestaciones ?? ''}
          error={errors.otras_prestaciones}
          onChange={(value) => changeDetails('otras_prestaciones', value)}
        />
        </div>}

        {paso === 1 && <div className="paso-panel grid min-w-0 gap-3">
          {services.length > 0 ? (
            <section className="wizard-collection-panel" data-open={showServicesList || undefined} aria-label="Servicios para evaluar el derecho">
              <div className="wizard-collection-head">
                <div className="wizard-collection-info">
                  <span className="surface-icon"><Briefcase aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                  <div className="grid min-w-0 gap-1">
                    <h3 className="m-0 text-sm font-bold text-slate-950">
                      Servicios cargados ({services.length})
                    </h3>
                    <div className="wizard-collection-chips">
                      <span className="wizard-chip is-positive">{servicesSummary.conAportes} con aportes</span>
                      {servicesSummary.sinAportes > 0 && (
                        <span className="wizard-chip is-warning">{servicesSummary.sinAportes} sin aportes</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="wizard-collection-actions">
                  <button
                    type="button"
                    className={secondaryButton + ' inline-flex items-center gap-1.5'}
                    onClick={() => {
                      addServiceRows([conOrigen({ desde: '', hasta: '', tipo: 'dependencia', con_aportes: true }, { fuente: 'manual' })], setServices)
                      setServicesOpen(true)
                    }}
                  >
                    <Plus aria-hidden="true" size={15} /> Agregar servicio
                  </button>
                  <button
                    type="button"
                    className="wizard-collection-toggle"
                    aria-expanded={showServicesList}
                    onClick={() => setServicesOpen(!showServicesList)}
                  >
                    <span>{showServicesList ? 'Ocultar servicios' : `Mostrar servicios (${services.length})`}</span>
                    <ChevronDown aria-hidden="true" size={16} className="wizard-collection-chevron" />
                  </button>
                </div>
              </div>
              <div className="wizard-collection-collapse" data-open={showServicesList || undefined}>
                <div className="wizard-collection-collapse-inner" inert={!showServicesList ? true : undefined}>
                  <div className="wizard-collection-scroll">
                    {services.map((service, index) => (
                      <fieldset key={service.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/45 p-3 sm:p-4">
                        <legend className="px-1 text-sm font-bold text-slate-700">Servicio {index + 1}</legend>
                        <FuenteServicio servicio={service} />
                        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                          <CaseInput
                            id={`derecho-srv-desde-${service.id}`}
                            label="Servicio desde"
                            type="date"
                            required
                            value={service.desde}
                            error={errors[`servicios.${index}.desde`]}
                            onChange={(desde) => setServices((rows) => rows.map((r, p) => (p === index ? { ...r, desde } : r)))}
                          />
                          <CaseInput
                            id={`derecho-srv-hasta-${service.id}`}
                            label="Servicio hasta"
                            type="date"
                            required
                            value={service.hasta}
                            error={errors[`servicios.${index}.hasta`]}
                            onChange={(hasta) => setServices((rows) => rows.map((r, p) => (p === index ? { ...r, hasta } : r)))}
                          />
                          <CaseSelect
                            id={`derecho-srv-tipo-${service.id}`}
                            label="Tipo de servicio"
                            options={serviceTypes}
                            required
                            value={service.tipo}
                            onChange={(tipo) => setServices((rows) => rows.map((r, p) => (p === index ? { ...r, tipo } : r)))}
                          />
                          <ServiceFundField
                            id={`derecho-srv-caja-${service.id}`}
                            service={service}
                            errors={errors}
                            path={`servicios.${index}`}
                            onChange={(change) => setServices((rows) => rows.map((r, p) => (p === index ? { ...r, ...change } : r)))}
                          />
                          <ServiceClassField
                            id={`derecho-srv-regimen-${service.id}`}
                            service={service}
                            errors={errors}
                            path={`servicios.${index}`}
                            onChange={(change) => setServices((rows) => rows.map((r, p) => (p === index ? { ...r, ...change } : r)))}
                          />
                          <label className="flex min-h-11 items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={service.con_aportes}
                              className="size-4.5 accent-accent"
                              onChange={(event) => setServices((rows) => rows.map((r, p) => (p === index
                                ? { ...r, con_aportes: event.target.checked }
                                : r)))}
                            />
                            Con aportes
                          </label>
                          {!service.caja && (
                            <label className="flex min-h-11 items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={service.moratoria ?? false}
                                className="size-4.5 accent-accent"
                                onChange={(event) => setServices((rows) => rows.map((r, p) => (p === index
                                  ? { ...r, moratoria: event.target.checked || undefined, regimen_moratoria: undefined }
                                  : r)))}
                              />
                              Por moratoria
                            </label>
                          )}
                          {service.moratoria && (
                            <CaseSelect<keyof typeof moratoriumRegimes | ''>
                              id={`derecho-srv-moratoria-${service.id}`}
                              label="Régimen de la moratoria"
                              options={moratoriumRegimes}
                              emptyLabel="Sin indicar"
                              value={service.regimen_moratoria ?? ''}
                              onChange={(value) => setServices((rows) => rows.map((r, p) => (p === index
                                ? { ...r, regimen_moratoria: value || undefined }
                                : r)))}
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          className={secondaryButton + ' justify-self-start'}
                          onClick={() => setServices((rows) => rows.filter((r) => r.id !== service.id))}
                        >
                          Quitar servicio {index + 1}
                        </button>
                      </fieldset>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <p className="m-0 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-600">
              Podés evaluar sin cargar ninguno: dice cuántos años faltan y si corresponde la PUAM por la edad.
            </p>
          )}

          {services.length === 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={secondaryButton + ' inline-flex items-center gap-1.5'}
                onClick={() => {
                  addServiceRows([conOrigen({ desde: '', hasta: '', tipo: 'dependencia', con_aportes: true }, { fuente: 'manual' })], setServices)
                  setServicesOpen(true)
                }}
              >
                <Plus aria-hidden="true" size={16} /> Agregar servicio
              </button>
            </div>
          )}

          {/* Después de los servicios: son otras maneras de sumarlos, para cuando la Historia Laboral no alcanza. */}
          <CertificadoServicios cotejo={cotejo} disabled={busyImport || evaluando} />
          <SicamServicios servicios={services} remuneraciones={payRows} disabled={busyImport || evaluando} onAgregar={agregarSicam} />
          <PlanillaInput
            id="derecho-csv-servicios"
            label="Elegir un archivo CSV de servicios"
            columns="Columnas: desde, hasta, tipo (dependencia o autónomo) y con aportes (sí o no)."
            example={'01/03/1990\t31/12/1999\tdependencia\tsí'}
            onBusy={setBusyImport}
            onImport={(text) => {
              const documento = siguienteDocumento(services)
              const count = addServiceRows(importServiceRows(text).map((s) => conOrigen(s, { fuente: 'planilla', documento })), setServices)
              if (count > 0 && count <= 2) setServicesOpen(true)
              return count
            }}
          />

          {hasDifferential && (
            <DifferentialSection
              note={differentialNote(prestacion, 'general')}
              draft={differential}
              sex={caseDetails.afiliado.sexo}
              errors={errors}
              clearErrors={(...fields) => setErrors((cur) => Object.fromEntries(Object.entries(cur).filter(([key]) =>
                !fields.some((f) => key === f || key.startsWith(f + '.')))))}
              requestDate={fechaEval}
              onService={(index, change) => setServices((rows) => rows.map((row, pos) => (pos === index ? { ...row, ...change } : row)))}
              onRequestDate={setFechaEval}
            />
          )}
        </div>}

        {sinRespuesta && (
          <p role="alert" className="callout-banner is-warning m-0">
            No se pudo verificar el derecho para estos datos. El servicio puede no estar disponible en esta versión.
            Conservamos la carga para que puedas volver a evaluarla.
          </p>
        )}
        {errorApi && !sinRespuesta && (
          <div role="alert" className="callout-banner is-danger m-0 grid gap-1">
            <p className="m-0">{mensajeLegible(errorApi.mensaje)}</p>
            <DatosRechazados error={errorApi} puedeCorregir={['fecha_evaluacion', 'afiliado', 'fecha_diagnostico', 'otras_prestaciones', 'servicios']}
              onCorregir={(campo, problema) => {
                setPaso(pasoDelCampo(campo))
                setErrors({ [campo]: problema })
              }} />
            <CodigoSolicitud error={errorApi} />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {(paso === 1 || services.length > 0) && (
            <button type="button" className={secondaryButton + ' me-auto'} disabled={evaluando || busyImport} onClick={() => irAlPaso(paso === 1 ? 0 : 1)}>
              {paso === 1 ? 'Atrás' : `Revisar ${plural(services.length, 'servicio', 'servicios')}`}
            </button>
          )}
          <button type="submit" className="inicio-primario" disabled={evaluando || busyImport}>
            {paso === 0 && services.length === 0 ? 'Continuar' : (
              <>
                <ShieldCheck aria-hidden="true" size={17} />
                {evaluando ? 'Evaluando derecho…' : 'Evaluar derecho'}
              </>
            )}
          </button>
        </div>
      </form>
      </div>}>
      {resultado && (
        <div ref={resultRef} tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-5">
          {apiEnv.mode === 'mock' && (
            <p role="note" className="callout-banner is-warning m-0">Demostración con respuesta de ejemplo. No acredita el derecho de la persona consultada.</p>
          )}
          <DerechoVerdict
            result={resultado}
            onGoToHaber={goToHaber}
            onGoToMoratoria={goToMoratoria}
            onRevisarPuam={revisarPuam}
          />
          {apiEnv.mode === 'backend' && viaDelHaber && (
            <EstimacionDelHaber key={viaDelHaber} evaluada={solicitud!} via={viaDelHaber} datos={caseDetails}
              alta={caseDetails.fecha_cese === solicitud!.fecha_evaluacion && caseDetails.periodo_alta
                ? caseDetails.periodo_alta : altaDespuesDe(solicitud!.fecha_evaluacion, ultimoMes)}
              onContinuar={() => goToHaber(viaDelHaber === resultado.prestacion ? undefined : viaDelHaber as 'edad_avanzada' | 'jubilacion_ordinaria')} />
          )}
          {/* En papel no va el formulario: estos son los datos con que se evaluó. */}
          <p className="solo-impresion m-0 text-sm">
            Datos declarados: {solicitud?.afiliado.sexo === 'mujer' ? 'mujer' : 'varón'}, nacimiento {formatIsoDate(solicitud!.afiliado.fecha_nacimiento)}
            {' · '}{plural(solicitud?.servicios?.length ?? 0, 'servicio declarado', 'servicios declarados')}
          </p>
          <h3 className="m-0 text-base font-semibold text-slate-900">
            Edad y servicios · {benefits[resultado.prestacion]}
          </h3>
          <DerechoKpis result={resultado} />

          <div className="haber-modulos">
            <HaberModulo
              id="derecho-requisitos"
              anchorTarget="derecho-requisitos"
              title="Requisitos evaluados"
              summary={resultado.requisitos.map((r) => `${r.requisito}: ${r.cumple ? 'cumple' : 'no cumple'}`).join(' · ')}
              icon={ListChecks}
              tone={lecturaDerecho(resultado).estado === 'cumple' ? 'positive' : 'warning'}
              open={openModules.requisitos}
              onToggle={() => toggleModule('requisitos')}
            >
              <ul data-pluma="tilda" className="m-0 grid gap-2 p-4 sm:p-6">
                {resultado.requisitos.map((req) => (
                  <li key={req.requisito} className="flex list-none items-start gap-2.5 text-sm">
                    {req.cumple
                      ? <CheckCircle2 aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-positive" />
                      : <XCircle aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-danger" />}
                    <span>
                      <strong>{req.requisito}:</strong> {req.detalle}
                    </span>
                  </li>
                ))}
              </ul>
            </HaberModulo>

            <HaberModulo
              id="derecho-alternativas"
              anchorTarget="derecho-alternativas"
              title="Otras vías con estos mismos datos"
              summary={resultado.alternativas.some((a) => estadoVia(a) === 'pendiente')
                ? 'Hay condiciones que debés confirmar ante ANSES'
                : plural(resultado.alternativas.length, 'vía evaluada', 'vías evaluadas')}
              icon={Route}
              tone={resultado.alternativas.some((a) => estadoVia(a) === 'pendiente') ? 'warning' : 'default'}
              open={openModules.alternativas}
              onToggle={() => toggleModule('alternativas')}
            >
              <DerechoAlternativas alternativas={resultado.alternativas} periodo={resultado.fecha_evaluacion.slice(0, 7)} />
            </HaberModulo>

            <HaberModulo
              id="derecho-trazabilidad"
              anchorTarget="derecho-trazabilidad"
              title="Trazabilidad normativa"
              summary={`${resultado.trazabilidad.length} pasos normativos verificables`}
              icon={Gavel}
              open={openModules.trazabilidad}
              onToggle={() => toggleModule('trazabilidad')}
            >
              <div className="grid gap-4 p-4 sm:p-6">
                {resultado.advertencias.length > 0 && (
                  <ul className="callout-banner is-warning m-0 grid gap-1 ps-6 text-xs">
                    {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
                  </ul>
                )}
                <StepTraceList steps={resultado.trazabilidad.map((paso) =>
                  paso.paso === 'Evaluación final del derecho' && paso.unidad === 'texto'
                    ? { ...paso, paso: 'Lectura orientativa de Iusia', formula: lecturaDerecho(resultado).detalle, valor: lecturaDerecho(resultado).titulo }
                    : paso
                )} />
                <CriteriosAplicados criterios={resultado.criterios} />
              </div>
            </HaberModulo>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Clock3 aria-hidden="true" size={14} />
            <span>Consulta orientativa. ANSES verifica la documentación y resuelve el otorgamiento.</span>
          </div>
        </div>
      )}
      </Mesa>
      {guardado && !vigente && !mesa.hay && (
        <p role="status" className="callout-banner is-warning m-0">
          La evaluación anterior no corresponde a los datos actuales. Volvé a evaluar el derecho para ver las vías posibles.
        </p>
      )}
    </div>
  )
}
