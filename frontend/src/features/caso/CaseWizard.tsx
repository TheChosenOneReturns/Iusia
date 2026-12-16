import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Download } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { ZodIssue } from 'zod'
import { apiEnv } from '../../api/client'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { calculateInitial, initialExample, type InitialCalculation } from '../haber-inicial/initialCalculation'
import {
  averageModes, benefits, criteria, detailsSchema, normalizeServiceMoratoria, payDetailsSchema, prepareCase, serviceTypes,
  servicesSchema, withInsalubrityDeclaration, type CaseDetails, type CaseRequest, type PayInput, type ServiceInput,
} from './caseDraft'
import { CaseInput, CaseSelect, FoldedField, PlanillaInput, secondaryButton } from './CaseFields'
import {
  activityLabels, admitsSex, differentialLabels, manualActivity, modalityLabels, requiresDeclaredThresholds, sexLimit,
  usesInsalubrityDeclaration, usesRequestDate,
  type ActivityChoice, type DifferentialRegime,
} from './differentialRegime'
import { activitiesOf, useDifferentialCatalog } from './differentialCatalog'
import { DifferentialActivityFields } from './DifferentialActivityFields'
import { InsalubrityDeclarationFields } from './InsalubrityDeclarationFields'
import { importPayRows, importServiceRows } from './historyCsv'
import { HistoryDocumentInput } from './HistoryDocumentInput'
import { moratoriumRegimes, zonasAustrales, type ZonaAustral } from './caseLabels'
import { SpecialRegimeFields } from './SpecialRegimeFields'
import {
  baseModes, initialRegimeDraft, normalizeRegimeDraft, parseRegime, regimeLabels, scopeLabels,
  usesLimit, type RegimeDraft,
} from './specialRegime'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { isNoData } from '../../lib/apiErrors'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { MonthlyLedger } from '../../components/ui/MonthlyLedger'
import { remunerationText } from '../../components/ui/ledgerTexts'
import { useCaseField } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import { AnimatedAsset } from '../../components/motion/AnimatedAsset'
import { OtherBenefitsField } from '../garantias/OtherBenefitsField'

/**
 * Los pasos de la carga (DESIGN.md §11.5). El del régimen especial (0.5) aparece solo cuando hace falta, entre los
 * datos y los servicios: los demás conservan su número, así un borrador guardado sigue en su paso.
 */
const stepLabels: Record<number, string> = { 0: 'Datos del caso', 0.5: 'Régimen', 1: 'Servicios', 2: 'Remuneraciones', 3: 'Revisión' }
const sexOptions = { mujer: 'Mujer', varon: 'Varón' }
const serviceRegimeOptions = { '': 'Servicio común', ...differentialLabels }
const emptyThresholds = { edad: '', anios_servicios: '' }
/** Qué ejemplo del contrato devuelve Prism para la solicitud armada (`initialExample`). */
const mockExampleNotes = {
  jubilacion_ley_27675: 'Con la jubilación de la Ley 27.675, muestra el ejemplo de un varón de 52 años con 22 de servicios.',
  jubilacion_ley_27675_con_hijos: 'Con la jubilación de la Ley 27.675 y tareas de cuidado, muestra el ejemplo de una mujer con 18 años de servicios y dos hijos.',
  regimen_docente: 'Con la remuneración del cargo al cese, muestra el ejemplo docente.',
  docente_con_prorrateo: 'Con menos años docentes de los que pide la ley, muestra el ejemplo de 15 años docentes y 14 en un comercio.',
  docente_con_bonificacion: 'Con años en educación especial, muestra el ejemplo de 23 años docentes que cuentan 25.',
  docente_con_deduccion: 'Con cargos, muestra el ejemplo docente con dos cargos al cese, que paga la deducción del art. 9 ap. 2.',
  docente_con_titulo: 'Con título de ejecución, muestra el ejemplo docente cuya sentencia excluye la deducción.',
  magistrado_por_cargos: 'Para magistratura y servicio exterior, muestra el ejemplo del magistrado con dos cargos y el límite del cargo.',
  universitaria_simultanea: 'Con simultaneidad, muestra el ejemplo de la profesora adjunta con 27 años simultáneos.',
  construccion_prorrateo_subsidiario: 'Con servicios en la construcción, muestra el ejemplo que no llega a los 144 meses de la ventana y se prorratea.',
  regimen_diferencial_rural: 'Para servicios rurales, muestra el ejemplo rural.',
  tareas_penosas_petrolero: 'Para petroleros y gasíferos, muestra el ejemplo del petrolero con 15 años en boca de pozo.',
  equivalencia_diferencial: 'Para petroleros sin servicios comunes, muestra el ejemplo de 30 años en boca de pozo, con los años equivalentes.',
  tareas_penosas_camionero_autonomo: 'Para camioneros autónomos, muestra el ejemplo del camionero con 20 años de actividad.',
  insalubre_con_declaracion_posterior: 'Con la declaración de insalubridad, muestra el ejemplo de un servicio desde 2000 en un lugar declarado insalubre en 2010.',
  tareas_penosas_regimen_general: 'Para las demás tareas penosas, discapacidad o ceguera, muestra el ejemplo de minas subterráneas, que cumple por el régimen general.',
  con_otra_prestacion: 'Con otras prestaciones, muestra el ejemplo de un haber mínimo que se cobra junto con una pensión.',
  zona_austral: 'Con zona austral, muestra el caso dorado en Chubut, con la bonificación del 40 %.',
  detalle_promedio: 'Con remuneraciones, muestra el ejemplo con el detalle de los 120 meses del promedio.',
} as const satisfies Record<NonNullable<ReturnType<typeof initialExample>>, string>
const lastCessationReview: Partial<Record<RegimeDraft['regimen'], string>> = {
  docente_universitario: 'Último cese en la universidad',
  investigador: 'Último cese en la investigación',
  magistrado: 'Último cese en un cargo del Anexo I de la Ley 24.018',
}
const careFields = {
  nacidos: 'Hijos nacidos con vida',
  adoptados: 'Hijos adoptados',
  con_discapacidad: 'Hijos con discapacidad',
  con_auh: 'Hijos con AUH',
} as const

const primaryButton = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary shadow-xs hover:bg-primary-hover cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
const fieldGrid = 'grid min-w-0 gap-4 sm:grid-cols-2'
const rowBox = 'grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/45 p-3 sm:p-4'

export interface CaseDraftSnapshot {
  prestacion: CaseDetails['prestacion']
  criterio: CaseDetails['criterio_actualizacion']
  periodoAlta: string
  regimen: RegimeDraft['regimen']
  differential?: DifferentialRegime
  servicesCount: number
  paySummary: string
}

type Row<T> = T & { id: number }
type Errors = Record<string, string>

/** El valor actual de las tareas de cuidado, para el rótulo plegado. */
function careSummary(hijos?: Partial<Record<keyof typeof careFields, string>>) {
  const total = Object.values(hijos ?? {}).reduce((sum, value) => sum + (/^\d+$/.test(value ?? '') ? Number(value) : 0), 0)
  return total === 0 ? 'Sin hijos declarados' : total === 1 ? '1 hijo declarado' : `${total} hijos declarados`
}

function downloadRequest(request: CaseRequest) {
  const url = URL.createObjectURL(new Blob(
    [JSON.stringify(request, null, 2) + '\n'],
    { type: 'application/json' },
  ))
  const link = document.createElement('a')
  link.href = url
  link.download = 'iusia-solicitud-haber-inicial.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function CaseReview({ request }: { request: CaseRequest }) {
  const special = request.regimen_especial
  const differential = request.servicios.find((service) => service.regimen_diferencial)?.regimen_diferencial
  const thresholds = request.requisitos_diferenciales
  const declarations = new Set(request.servicios.flatMap(({ declaracion_insalubridad: declaration }) =>
    declaration ? [`${formatIsoDate(declaration.fecha)} · ${declaration.norma}`] : []))
  const regime = request.regimen !== 'general' ? request.regimen : undefined
  const yesNo = (value?: boolean) => value === undefined ? undefined : value ? 'Sí' : 'No'
  const period = ({ desde, hasta }: { desde: string; hasta: string }) => formatIsoDate(desde) + ' a ' + formatIsoDate(hasta)
  const title = special?.titulo_ejecucion
  const simultaneity = special?.simultaneidad
  const regimeRows = special && regime && [
    ['Régimen', regimeLabels[regime]],
    ['Base del haber del régimen', baseModes(regime)[special.cargos ? 'cargos' : simultaneity ? 'simultaneidad' : 'manual']],
    [usesLimit(regime) ? 'Remuneración del cargo al cese, para el límite' : 'Remuneración del cargo al cese',
      special.remuneracion_cargo && formatPesos(special.remuneracion_cargo)],
    ['Promedio de las últimas 120 remuneraciones', special.promedio_remuneraciones && formatPesos(special.promedio_remuneraciones)],
    ['Años de servicios en el régimen', special.anios_servicios_regimen],
    ['Años frente a alumnos', special.anios_frente_a_alumnos],
    ['Años en escuelas muy desfavorables o de educación especial', special.anios_escuelas_desfavorables],
    ['Años continuos en el régimen', special.anios_continuos_regimen],
    [lastCessationReview[regime] ?? 'Último cese en el régimen', yesNo(special.ultimo_cese_en_regimen)],
    ['Los cinco años previos al cese, en el país', yesNo(special.ultimos_cinco_anios_en_el_pais)],
    ['Mejor cargo', simultaneity && `${simultaneity.mejor_cargo.cargo} · ${period(simultaneity.mejor_cargo)} · ${formatPesos(simultaneity.mejor_cargo.remuneracion)}`],
    ['Horas semanales del cargo simultáneo', simultaneity?.horas_semanales],
    ['Períodos simultáneos', simultaneity?.periodos.map(period).join(' · ')],
    ['Título de ejecución', title && `${title.tribunal} · ${title.autos}`],
    ['Sentencia', title && `Dictada el ${formatIsoDate(title.fecha_sentencia)}, firme el ${formatIsoDate(title.fecha_firmeza)} · ${title.fuente}`],
    ['Alcance de la sentencia', title?.alcance.map((scope) => scopeLabels[scope]).join(' · ')],
  ] as const
  return (
    <div className="grid gap-4">
      <p className="m-0 text-sm text-slate-700">
        Revisá la solicitud antes de enviarla al motor. Podés guardar una copia en tu equipo.
      </p>
      <dl className="m-0 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-slate-600">Prestación</dt>
          <dd className="m-0 font-medium">{benefits[request.prestacion]}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Criterio de actualización</dt>
          <dd className="m-0 font-medium">{criteria[request.criterio_actualizacion ?? 'oficial']}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Período de alta</dt>
          <dd className="m-0 font-medium tabular-amount">{formatPeriodo(request.periodo_alta)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Fecha de cese</dt>
          <dd className="m-0 font-medium tabular-amount">{formatIsoDate(request.fecha_cese)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Afiliado</dt>
          <dd className="m-0 font-medium">{sexOptions[request.afiliado.sexo]} · {formatIsoDate(request.afiliado.fecha_nacimiento)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">{special ? 'Base para el haber general' : 'Base para el haber'}</dt>
          <dd className="m-0 font-medium">
            {request.promedio_actualizado
              ? 'Simulación · ' + formatPesos(request.promedio_actualizado)
              : request.remuneraciones
                ? request.remuneraciones.length + ' remuneraciones'
                : 'Remuneraciones pendientes'}
          </dd>
        </div>
        {request.remuneraciones?.some((pay) => pay.tipo !== 'autonomo') && (
          <div>
            <dt className="text-sm text-slate-600">Criterio de los 120 meses</dt>
            <dd className="m-0 font-medium">{averageModes[request.modo_promedio ?? 'ultimas_120_remuneraciones']}</dd>
          </div>
        )}
        {differential && (
          <div>
            <dt className="text-sm text-slate-600">Régimen diferencial</dt>
            <dd className="m-0 font-medium">{differentialLabels[differential]}</dd>
          </div>
        )}
        {request.actividad_diferencial && (
          <div>
            <dt className="text-sm text-slate-600">Actividad del régimen</dt>
            <dd className="m-0 font-medium">{activityLabels[request.actividad_diferencial]}</dd>
          </div>
        )}
        {thresholds && (
          <div>
            <dt className="text-sm text-slate-600">Requisitos declarados del régimen</dt>
            <dd className="m-0 font-medium">Edad de {thresholds.edad} años · {thresholds.anios_servicios} años con aportes</dd>
          </div>
        )}
        {declarations.size > 0 && (
          <div>
            <dt className="text-sm text-slate-600">Declaración de insalubridad</dt>
            {[...declarations].map((declaration) => <dd key={declaration} className="m-0 font-medium break-words">{declaration}</dd>)}
          </div>
        )}
        {request.fecha_solicitud && (
          <div>
            <dt className="text-sm text-slate-600">Fecha de la solicitud</dt>
            <dd className="m-0 font-medium tabular-amount">{formatIsoDate(request.fecha_solicitud)}</dd>
          </div>
        )}
        {request.fecha_diagnostico && (
          <div>
            <dt className="text-sm text-slate-600">Fecha del diagnóstico</dt>
            <dd className="m-0 font-medium tabular-amount">{formatIsoDate(request.fecha_diagnostico)}</dd>
          </div>
        )}
        {request.otras_prestaciones !== undefined && (
          <div>
            <dt className="text-sm text-slate-600">Otras prestaciones (solo para el bono)</dt>
            <dd className="m-0 font-medium tabular-amount">{formatPesos(request.otras_prestaciones)}</dd>
          </div>
        )}
        {request.zona_austral && (
          <div>
            <dt className="text-sm text-slate-600">Zona austral</dt>
            <dd className="m-0 font-medium">{zonasAustrales[request.zona_austral]}</dd>
          </div>
        )}
      </dl>
      {regimeRows && (
        <div className="grid gap-2">
          <h3 className="m-0 text-sm font-semibold">Datos del régimen especial</h3>
          <dl className="m-0 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            {regimeRows.map(([label, value]) => value !== undefined && (
              <div key={label}>
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="m-0 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {special.cargos && (
            <ul aria-label="Cargos del régimen" className="m-0 grid gap-1 ps-5 text-sm">
              {special.cargos.map((cargo, index) => (
                <li key={index}>{cargo.cargo} · {period(cargo)} · <span className="tabular-amount">{formatPesos(cargo.remuneracion)}</span></li>
              ))}
            </ul>
          )}
        </div>
      )}
      {request.afiliado.hijos && (
        <ul className="m-0 grid gap-1 ps-5 text-sm">
          {(Object.keys(careFields) as (keyof typeof careFields)[]).map((key) => {
            const count = request.afiliado.hijos?.[key]
            return count !== undefined && <li key={key}>{careFields[key]} · {count}</li>
          })}
        </ul>
      )}
      <details>
        <summary className="min-h-9 cursor-pointer font-medium">Revisar {request.servicios.length} períodos de servicios</summary>
        <ul className="m-0 grid gap-2 ps-5 text-sm">
          {request.servicios.map((service, index) => (
            <li key={index}>
              {formatIsoDate(service.desde)} al {formatIsoDate(service.hasta)} · {serviceTypes[service.tipo]} · {service.con_aportes ? 'Con aportes' : 'Sin aportes'}
              {service.moratoria && ' · Por moratoria'}
              {service.moratoria && service.regimen_moratoria && ` (${moratoriumRegimes[service.regimen_moratoria]})`}
              {service.regimen_diferencial && ' · ' + differentialLabels[service.regimen_diferencial]}
              {service.declaracion_insalubridad && ` · Declarado insalubre el ${formatIsoDate(service.declaracion_insalubridad.fecha)}`}
            </li>
          ))}
        </ul>
      </details>
      {request.remuneraciones && (
        <details>
          <summary className="min-h-9 cursor-pointer font-medium">Revisar {request.remuneraciones.length} remuneraciones</summary>
          <ul className="m-0 grid gap-2 ps-5 text-sm">
            {request.remuneraciones.map((pay, index) => (
              <li key={index}>
                {formatPeriodo(pay.periodo)} · {serviceTypes[pay.tipo ?? 'dependencia']} · {formatPesos(pay.monto)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Nombre de cada campo que el motor puede señalar en `detalles`, como lo ve la persona. */
const fieldLabels: Record<string, string> = {
  fecha_cese: 'Fecha de cese',
  periodo_alta: 'Período de alta',
  remuneraciones: 'Remuneraciones',
  servicios: 'Servicios',
}

const emptyCaseDetails: CaseDetails = {
  periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: '', fecha_nacimiento: '' },
}

export function CaseWizard({
  onCalculated,
  onSnapshotChange,
}: {
  onCalculated: (calculation: InitialCalculation) => void
  onSnapshotChange?: (snapshot: CaseDraftSnapshot) => void
}) {
  const navigate = useNavigate()
  // El borrador vive en el caso (lib/caso): volver a la carga desde un resultado no borra nada (DESIGN.md §3.2).
  const [storedStep, setStep] = useCaseField('carga.paso', 0)
  const [direction, setDirection] = useState<'forward' | 'back'>()
  const [caseDetails, setCaseDetails] = useCaseField<CaseDetails>('carga.datos', emptyCaseDetails)
  const [storedRegime, setRegime] = useCaseField('carga.regimen', initialRegimeDraft)
  const regime = normalizeRegimeDraft(storedRegime)
  const [services, setServices] = useCaseField<Row<ServiceInput>[]>('carga.servicios', [])
  const [thresholdsByRegime, setThresholdsByRegime] = useCaseField<Partial<Record<DifferentialRegime, typeof emptyThresholds>>>('carga.requisitos', {})
  const [activityByRegime, setActivityByRegime] = useCaseField<Partial<Record<DifferentialRegime, ActivityChoice>>>('carga.actividad', {})
  const [requestDate, setRequestDate] = useCaseField('carga.fechaSolicitud', '')
  const [payRows, setPayRows] = useCaseField<Row<PayInput>[]>('carga.remuneraciones', [])
  const [mode, setMode] = useCaseField<'mensual' | 'simulacion'>('carga.modo', 'mensual')
  const [modoPromedio, setModoPromedio] = useCaseField<'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'>('carga.modo_promedio', 'ultimas_120_remuneraciones')
  const [average, setAverage] = useCaseField('carga.promedio', '')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [savedRequest, setRequest] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const request = savedRequest?.servicios.some((service) => !service.moratoria && service.regimen_moratoria)
    ? { ...savedRequest, servicios: savedRequest.servicios.map(normalizeServiceMoratoria) }
    : savedRequest
  const [compare, setCompare] = useCaseField('carga.comparar', false)
  // El nombre elegido al importar la Historia Laboral (nombra el caso al guardarlo) y lo último que se importó.
  const [caseName, setCaseName] = useCaseField<string | undefined>('carga.nombre', undefined)
  const [lastImport, setLastImport] = useCaseField<string | undefined>('carga.importacion', undefined)
  const session = useSession()
  const location = useLocation()
  const wantsImport = (location.state as { importar?: boolean } | null)?.importar === true
  const calculation = useMutation({
    mutationFn: ({ body, compare }: { body: CaseRequest; compare: boolean }) => calculateInitial(body, compare),
    gcTime: 0,
  })
  const canCompare = apiEnv.mode === 'backend' && request?.remuneraciones?.some((pay) => pay.tipo !== 'autonomo')
  const apiError = calculation.data?.error
  const calculationError = apiError?.mensaje ?? (calculation.isError || (calculation.isSuccess && !calculation.data.calculation)
    ? 'No pudimos obtener el resultado. Verificá la conexión al motor y volvé a calcular.'
    : undefined)
  // Los ids siguen después de los que ya hay en el caso, así no se repiten al volver a la pantalla.
  const nextId = useRef(Math.max(-1, ...services.map(({ id }) => id), ...payRows.map(({ id }) => id)) + 1)
  const heading = useRef<HTMLHeadingElement>(null)
  const errorSummary = useRef<HTMLDivElement>(null)
  const stepsWrapRef = useRef<HTMLDivElement>(null)
  const focusOnUpdate = useRef<'step' | 'errors' | null>(null)
  const showRegime = caseDetails.prestacion === 'jubilacion_ordinaria'
  const isLey27675 = caseDetails.prestacion === 'jubilacion_ley_27675'
  const hasRegimeStep = showRegime && regime.regimen !== 'general'
  const order = hasRegimeStep ? [0, 0.5, 1, 2, 3] : [0, 1, 2, 3]
  // Si el régimen volvió al general estando en su paso, la carga sigue en los datos del caso.
  const step = order.includes(storedStep) ? storedStep : Math.floor(storedStep)
  const stepIndex = order.indexOf(step)
  const canUseDifferential = showRegime && regime.regimen === 'general'
  const differentialRegime = services.find((service) => service.regimen_diferencial)?.regimen_diferencial
  const thresholds = differentialRegime ? thresholdsByRegime[differentialRegime] ?? emptyThresholds : emptyThresholds
  const catalog = useDifferentialCatalog(canUseDifferential && differentialRegime !== undefined)
  const regimeActivities = activitiesOf(catalog.data, differentialRegime)
  const storedChoice = differentialRegime ? activityByRegime[differentialRegime] : undefined
  const knownChoice = storedChoice === manualActivity || regimeActivities.some(({ codigo }) => codigo === storedChoice)
  // Un borrador anterior a T-55 tiene los requisitos declarados y no la actividad: es la carga manual.
  const activityChoice: ActivityChoice = knownChoice && storedChoice ? storedChoice
    : storedChoice === undefined && (thresholds.edad || thresholds.anios_servicios) ? manualActivity : ''
  const declaresActivity = canUseDifferential && requiresDeclaredThresholds(differentialRegime)
  const activityDetail = declaresActivity ? regimeActivities.find(({ codigo }) => codigo === activityChoice) : regimeActivities[0]
  const showThresholds = declaresActivity && activityChoice === manualActivity
  const showDeclaration = canUseDifferential && usesInsalubrityDeclaration(differentialRegime, activityChoice)
  const showRequestDate = canUseDifferential && usesRequestDate(differentialRegime)
  const mockExample = request && initialExample(request)
  const showCare = ((canUseDifferential && !differentialRegime) || isLey27675) && caseDetails.afiliado.sexo === 'mujer'
  const emptyCase = services.length === 0 && payRows.length === 0 && !caseDetails.periodo_alta && !caseDetails.fecha_cese
  // El motor dice qué dato corregir (T-64): la fecha de cese lleva de vuelta a ese campo.
  const ceseProblem = apiError?.detalles?.find(({ campo }) => campo === 'fecha_cese')?.problema

  useEffect(() => {
    if (!onSnapshotChange) return
    const paySummary =
      mode === 'simulacion'
        ? average.trim()
          ? 'Simulación informada'
          : 'Simulación pendiente'
        : payRows.length > 0
          ? `${payRows.length} ${payRows.length === 1 ? 'remuneración' : 'remuneraciones'}`
          : 'Sin remuneraciones cargadas'
    onSnapshotChange({
      prestacion: caseDetails.prestacion,
      criterio: caseDetails.criterio_actualizacion,
      periodoAlta: caseDetails.periodo_alta,
      regimen: showRegime ? regime.regimen : 'general',
      differential: canUseDifferential ? differentialRegime : undefined,
      servicesCount: services.length,
      paySummary,
    })
  }, [
    onSnapshotChange,
    caseDetails.prestacion,
    caseDetails.criterio_actualizacion,
    caseDetails.periodo_alta,
    showRegime,
    regime.regimen,
    canUseDifferential,
    differentialRegime,
    services.length,
    mode,
    average,
    payRows.length,
  ])

  useLayoutEffect(() => {
    if (focusOnUpdate.current === 'step') heading.current?.focus()
    if (focusOnUpdate.current === 'errors') errorSummary.current?.focus()
    focusOnUpdate.current = null
  }, [step, errors])

  useLayoutEffect(() => {
    const wrap = stepsWrapRef.current
    if (!wrap) return
    let last = ''
    let observerRaf = 0
    const place = () => {
      const active = wrap.querySelector<HTMLElement>('.wizard-step[aria-current="step"]')
      if (!active) {
        if (last !== '') {
          last = ''
          wrap.style.removeProperty('--slider-h')
        }
        return
      }
      const wrapBox = wrap.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      const x = Math.round(box.left - wrapBox.left)
      const y = Math.round(box.top - wrapBox.top)
      const w = Math.round(box.width)
      const h = Math.round(box.height)
      const key = `${x},${y},${w},${h}`
      if (key === last) return
      last = key
      wrap.style.setProperty('--slider-x', `${x}px`)
      wrap.style.setProperty('--slider-y', `${y}px`)
      wrap.style.setProperty('--slider-w', `${w}px`)
      wrap.style.setProperty('--slider-h', `${h}px`)
    }
    const schedulePlace = () => {
      if (observerRaf) return
      observerRaf = requestAnimationFrame(() => {
        observerRaf = 0
        place()
      })
    }
    place()
    const frame = requestAnimationFrame(() => wrap.setAttribute('data-slider-ready', ''))
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedulePlace) : undefined
    observer?.observe(wrap)
    window.addEventListener('resize', schedulePlace)
    return () => {
      cancelAnimationFrame(frame)
      if (observerRaf) cancelAnimationFrame(observerRaf)
      observer?.disconnect()
      window.removeEventListener('resize', schedulePlace)
    }
  }, [step, order.length])

  function changeStep(next: number) {
    calculation.reset()
    focusOnUpdate.current = 'step'
    setErrors({})
    setDirection(next > step ? 'forward' : 'back')
    setStep(next)
  }

  function showErrors(issues: ZodIssue[]) {
    focusOnUpdate.current = 'errors'
    setErrors(Object.fromEntries(issues.map(({ path, message }) => [path.join('.'), message])))
  }

  function clearErrors(...fields: string[]) {
    setErrors((current) => {
      const remaining = { ...current }
      for (const field of fields) delete remaining[field]
      return remaining
    })
  }

  function changeDetails<K extends keyof CaseDetails>(key: K, value: CaseDetails[K]) {
    setCaseDetails((current) => ({ ...current, [key]: value }))
    clearErrors(key)
  }

  function changeBenefit(prestacion: CaseDetails['prestacion']) {
    // El diagnóstico es un dato de salud: no queda en el borrador de otra prestación, tampoco en la solicitud ya armada.
    const keepsDiagnosis = prestacion === 'jubilacion_ley_27675'
    setCaseDetails((current) => ({ ...current, prestacion, fecha_diagnostico: keepsDiagnosis ? current.fecha_diagnostico : undefined }))
    if (!keepsDiagnosis && savedRequest?.fecha_diagnostico) setRequest(undefined)
    clearErrors('prestacion', 'fecha_solicitud', 'fecha_diagnostico')
  }

  /** Borra las claves de error y sus subclaves: `cargos` borra también `cargos.0.hasta`. */
  function clearErrorTrees(...fields: string[]) {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) =>
      !fields.some((field) => key === field || key.startsWith(field + '.')))))
  }

  function changeRegime<K extends keyof RegimeDraft>(key: K, value: RegimeDraft[K], clear: string[] = [key]) {
    if (key === 'regimen') {
      setRegime({ ...initialRegimeDraft, regimen: value as RegimeDraft['regimen'] })
      clearErrorTrees(...Object.keys(initialRegimeDraft))
    } else {
      setRegime((current) => ({ ...normalizeRegimeDraft(current), [key]: value }))
      clearErrorTrees(...clear, ...(key === 'anios_servicios_regimen'
        ? ['anios_frente_a_alumnos', 'anios_escuelas_desfavorables', 'anios_continuos_regimen'] : []))
    }
  }

  function changeAffiliate<K extends keyof CaseDetails['afiliado']>(key: K, value: CaseDetails['afiliado'][K]) {
    setCaseDetails((current) => ({ ...current, afiliado: { ...current.afiliado, [key]: value } }))
    clearErrors('afiliado.' + key, 'fecha_cese')
  }

  function addRows<T extends object>(rows: T[], setRows: (action: (previous: Row<T>[]) => Row<T>[]) => void) {
    const additions = rows.map((row) => ({ ...row, id: nextId.current++ }))
    setRows((previous) => [...previous, ...additions])
    clearErrors('servicios')
    return additions.length
  }

  function changeService(index: number, change: Partial<ServiceInput>) {
    setServices((rows) => rows.map((row, i) => i === index ? { ...row, ...change } : row))
    clearErrors(
      ...Object.keys(change).map((key) => 'servicios.' + index + '.' + key), 'servicios.' + index + '.hasta',
      // La moratoria y el tipo cambian lo que se le exige al régimen del servicio.
      'servicios.' + index + '.regimen_diferencial',
      ...('regimen_diferencial' in change
        ? ['servicios', 'actividad_diferencial', 'fecha_solicitud', 'requisitos_diferenciales.edad', 'requisitos_diferenciales.anios_servicios']
        : []),
    )
  }

  function changeActivity(choice: ActivityChoice) {
    if (!differentialRegime) return
    setActivityByRegime((current) => ({ ...current, [differentialRegime]: choice }))
    clearErrors(
      'actividad_diferencial', 'requisitos_diferenciales.edad', 'requisitos_diferenciales.anios_servicios',
      ...services.flatMap((_, index) => ['regimen_diferencial', 'declaracion_insalubridad.fecha', 'declaracion_insalubridad.norma']
        .map((field) => 'servicios.' + index + '.' + field)),
    )
  }

  function changeDeclaration(index: number, declaracion_insalubridad: NonNullable<ServiceInput['declaracion_insalubridad']>) {
    setServices((rows) => rows.map((row, i) => i === index ? { ...row, declaracion_insalubridad } : row))
    clearErrors(...['fecha', 'norma'].map((field) => 'servicios.' + index + '.declaracion_insalubridad.' + field))
  }

  function changeThreshold(field: keyof typeof emptyThresholds, value: string) {
    if (!differentialRegime) return
    setThresholdsByRegime((current) => ({
      ...current, [differentialRegime]: { ...(current[differentialRegime] ?? emptyThresholds), [field]: value },
    }))
    clearErrors('requisitos_diferenciales.' + field)
  }

  function changePay(index: number, change: Partial<PayInput>) {
    setPayRows((rows) => rows.map((row, i) => i === index ? { ...row, ...change } : row))
    clearErrors(...Object.keys(change).map((key) => 'remuneraciones.' + index + '.' + key))
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || calculation.isPending) return
    if (step === 3) {
      if (request) {
        calculation.mutate({ body: request, compare: !!canCompare && compare }, {
          onSuccess: ({ calculation }) => {
            if (calculation) {
              onCalculated(calculation)
              void navigate('/haber-inicial')
            }
          },
        })
      }
      return
    }
    const details = detailsSchema.safeParse({
      ...caseDetails,
      fecha_solicitud: isLey27675 ? requestDate : undefined,
      fecha_diagnostico: isLey27675 ? caseDetails.fecha_diagnostico ?? '' : undefined,
      afiliado: {
        ...caseDetails.afiliado,
        hijos: showCare ? caseDetails.afiliado.hijos : undefined,
      },
    })
    // Con régimen especial, sus datos se validan en su propio paso: en los datos del caso todavía no se cargaron.
    const validatedRegime = parseRegime(showRegime && (step > 0 || !hasRegimeStep) ? regime : initialRegimeDraft, details.data?.fecha_cese)
    if (!details.success || !validatedRegime.success) {
      showErrors([
        ...(!details.success ? details.error.issues : []),
        ...(!validatedRegime.success ? validatedRegime.issues : []),
      ])
      return
    }
    if (step >= 1) {
      if (differentialRegime && !canUseDifferential) {
        showErrors([{
          code: 'custom', path: ['servicios'],
          message: isLey27675
            ? 'La jubilación de la Ley 27.675 no se combina con servicios diferenciales: dejalos como servicio común o cambiá la prestación.'
            : 'Los servicios diferenciales requieren jubilación ordinaria y régimen general.',
        }])
        return
      }
      if (declaresActivity && activityChoice === '') {
        showErrors([{
          code: 'custom', path: ['actividad_diferencial'],
          message: 'Elegí la actividad del catálogo o «Otra actividad» para cargar los requisitos de su norma.',
        }])
        return
      }
      // La norma de las telefonistas es solo para mujeres: con otro sexo, la API responde 422 (contrato T-121).
      if (activityDetail && !admitsSex(activityDetail, details.data.afiliado.sexo)) {
        showErrors([{
          code: 'custom', path: ['actividad_diferencial'],
          message: `La norma de esta actividad es ${sexLimit(activityDetail)?.toLowerCase()}. Elegí otra o revisá el dato del caso.`,
        }])
        return
      }
      // Solo viajan los campos de una vía: la actividad del catálogo o los requisitos declarados (si no, 422).
      const parsedServices = servicesSchema.safeParse({
        servicios: services.map((service) => withInsalubrityDeclaration(service, showDeclaration)),
        actividad_diferencial: declaresActivity && activityChoice !== manualActivity ? activityChoice : undefined,
        requisitos_diferenciales: showThresholds ? thresholds : undefined,
        fecha_solicitud: showRequestDate && requestDate ? requestDate : undefined,
      })
      // La modalidad sale del catálogo: un servicio del régimen de otro tipo da 422 (contrato T-48).
      const modality = activityDetail?.modalidad
      const modalityIssues: ZodIssue[] = modality && modality !== 'cualquiera'
        ? services.flatMap((service, index) => service.regimen_diferencial && service.tipo !== modality ? [{
          code: 'custom' as const, path: ['servicios', index, 'regimen_diferencial'],
          message: `La actividad exige servicios ${modalityLabels[modality].toLowerCase()}.`,
        }] : [])
        : []
      if (!parsedServices.success || modalityIssues.length > 0) {
        showErrors([...parsedServices.error?.issues ?? [], ...modalityIssues])
        return
      }
      const declaredAge = parsedServices.data.requisitos_diferenciales?.edad
      const generalAge = details.data.afiliado.sexo === 'mujer' ? 60 : 65
      const requestedOn = parsedServices.data.fecha_solicitud
      const dateIssues: ZodIssue[] = [
        ...(declaredAge !== undefined && declaredAge > generalAge ? [{
          code: 'custom' as const, path: ['requisitos_diferenciales', 'edad'],
          message: `La edad declarada debe ser como máximo de ${generalAge} años para este caso.`,
        }] : []),
        ...(requestedOn !== undefined && requestedOn <= details.data.afiliado.fecha_nacimiento ? [{
          code: 'custom' as const, path: ['fecha_solicitud'], message: 'La solicitud debe ser posterior al nacimiento.',
        }] : []),
      ]
      if (dateIssues.length > 0) {
        showErrors(dateIssues)
        return
      }
      if (step === 2) {
        const pay = payDetailsSchema.safeParse({
          modo: mode,
          remuneraciones: payRows,
          modo_promedio: modoPromedio,
          promedio_actualizado: average,
        })
        if (!pay.success) {
          showErrors(pay.error.issues)
          return
        }
        setRequest(prepareCase(details.data, parsedServices.data, pay.data, validatedRegime.data))
      }
    }
    changeStep(order[stepIndex + 1])
  }

  return (
    <form method="post" noValidate onSubmit={advance} aria-labelledby="case-step-heading"
      className="surface case-wizard grid min-w-0 gap-5 p-4 sm:p-6"
      data-direction={direction}
    >
      <div
        ref={stepsWrapRef}
        className="wizard-steps-wrap"
        style={{ '--step-progress': `${((stepIndex + 1) / order.length) * 100}%` } as CSSProperties}
      >
        <span aria-hidden="true" className="wizard-steps-slider" />
        <ol role="list" aria-label="Pasos de carga" className="wizard-steps">
          {order.map((position, index) => (
            <li
              key={position}
              aria-current={position === step ? 'step' : undefined}
              className={position < step ? 'wizard-step is-complete' : 'wizard-step'}
            >
              <span className="wizard-step-number" aria-hidden="true">
                {position < step ? <Check size={14} strokeWidth={2.5} /> : index + 1}
              </span>
              <span className="wizard-step-label">
                {stepLabels[position]}
                {position < step && <span className="sr-only">, completo</span>}
              </span>
            </li>
          ))}
        </ol>
        <span aria-hidden="true" className="wizard-steps-progress">
          <span className="wizard-steps-progress-fill" />
        </span>
      </div>
      <div className="wizard-heading border-t border-slate-200 pt-4">
        <h2 id="case-step-heading" tabIndex={-1} ref={heading} className="surface-heading m-0 scroll-mt-5">
          {stepLabels[step]}
        </h2>
        {/* Momento A: una hoja por paso completo; al calcular, el legajo se cierra (DESIGN.md §9.7). */}
        <AnimatedAsset name="expediente" state={calculation.isPending || calculation.isSuccess ? 'cerrado' : `paso-${stepIndex}`}
          inputs={{ hojas: calculation.isPending || calculation.isSuccess ? 4 : Math.min(stepIndex, 4), error: Object.keys(errors).length > 0 }} />
      </div>
      {Object.keys(errors).length > 0 && (
        <ErrorSummary ref={errorSummary} errors={errors} title={errors.servicios ?? 'Revisá estos campos antes de seguir'} />
      )}

      {/* La Historia Laboral ocupa el lugar principal solo con el caso vacío; después es una línea para importar otra (T-65). */}
      {step !== 0.5 && step < 3 && (
        <HistoryDocumentInput
          existing={{ services, payments: payRows }}
          destacado={step === 0 && emptyCase}
          compacto={!(step === 0 && emptyCase)}
          abierto={wantsImport}
          resumen={lastImport}
          actual={{ nombre: caseName ?? session.casoAbierto?.nombre, cese: caseDetails.fecha_cese || undefined }}
          onAdd={(importedServices, importedPayments, { sexo, nombre, cese }) => {
            if (importedServices.length > 0) addRows(importedServices, setServices)
            if (importedPayments.length > 0) {
              addRows(importedPayments, setPayRows)
              setMode('mensual')
            }
            if (sexo || cese) {
              setCaseDetails((current) => ({
                ...current,
                ...(cese ? { fecha_cese: cese } : {}),
                afiliado: { ...current.afiliado, ...(sexo ? { sexo } : {}) },
              }))
              if (cese) clearErrors('fecha_cese')
            }
            if (nombre) setCaseName(nombre)
            setLastImport(`Importaste ${importedServices.length} ${importedServices.length === 1 ? 'servicio' : 'servicios'} y ${importedPayments.length} ${importedPayments.length === 1 ? 'remuneración' : 'remuneraciones'}.`)
            setRequest(undefined)
          }}
        />
      )}

      {step === 0 && (
        <>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-bold text-slate-700">Prestación y fechas</legend>
            <div className={fieldGrid}>
              <CaseSelect id="prestacion" label="Prestación" options={benefits} required
                hint={isLey27675 ? 'Pide 50 años de edad, 20 de servicios y 10 desde el diagnóstico. El haber es el general.' : undefined}
                value={caseDetails.prestacion} onChange={changeBenefit} />
              <CaseSelect id="criterio_actualizacion" label="Criterio de actualización" options={criteria} required
                value={caseDetails.criterio_actualizacion} onChange={(value) => changeDetails('criterio_actualizacion', value)} />
              <CaseInput id="periodo_alta" label="Período de alta" type="month" required hint="AAAA-MM, por ejemplo 2026-11."
                value={caseDetails.periodo_alta} error={errors.periodo_alta} onChange={(value) => changeDetails('periodo_alta', value)} />
              <CaseInput id="fecha_cese" label="Fecha de cese" type="date" required
                value={caseDetails.fecha_cese} error={errors.fecha_cese} onChange={(value) => changeDetails('fecha_cese', value)} />
              {isLey27675 && (
                <>
                  <CaseInput id="fecha_solicitud" label="Fecha de la solicitud" type="date" required
                    hint="La edad y los años desde el diagnóstico se cuentan a esta fecha, no al cese."
                    value={requestDate} error={errors.fecha_solicitud}
                    onChange={(value) => { setRequestDate(value); clearErrors('fecha_solicitud', 'fecha_diagnostico') }} />
                  <CaseInput id="fecha_diagnostico" label="Fecha del diagnóstico" type="date" required
                    hint="Alcanza con la fecha: no hace falta decir cuál es la enfermedad. Queda en la solicitud del caso, que el PDF sellado lleva adjunta."
                    value={caseDetails.fecha_diagnostico ?? ''} error={errors.fecha_diagnostico}
                    onChange={(value) => changeDetails('fecha_diagnostico', value)} />
                </>
              )}
            </div>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-bold text-slate-700">Datos del afiliado</legend>
            <div className={fieldGrid}>
              <CaseSelect id="sexo" label="Sexo a efectos del régimen" options={sexOptions} emptyLabel="Seleccioná una opción" required
                value={caseDetails.afiliado.sexo} error={errors['afiliado.sexo']} onChange={(value) => changeAffiliate('sexo', value)} />
              <CaseInput id="fecha_nacimiento" label="Fecha de nacimiento" type="date" required
                value={caseDetails.afiliado.fecha_nacimiento} error={errors['afiliado.fecha_nacimiento']}
                onChange={(value) => changeAffiliate('fecha_nacimiento', value)} />
            </div>
          </fieldset>
          {showRegime && (
            <FoldedField title="Régimen de jubilación" value={regimeLabels[regime.regimen]} open={regime.regimen !== 'general' || Boolean(errors.regimen)}>
              <SpecialRegimeFields part="selector" draft={regime} errors={errors} onChange={changeRegime} />
            </FoldedField>
          )}
          {showCare && (
            <FoldedField title="Tareas de cuidado (hijos)" value={careSummary(caseDetails.afiliado.hijos)}
              open={careSummary(caseDetails.afiliado.hijos) !== 'Sin hijos declarados' || Object.keys(errors).some((key) => key.startsWith('afiliado.hijos'))}>
            <fieldset className="min-w-0">
              <legend className="visually-hidden">Tareas de cuidado</legend>
              <p className="mb-3 mt-0 text-sm text-slate-600">Completá únicamente los datos documentados que correspondan al caso.</p>
              <div className={fieldGrid}>
                {(Object.keys(careFields) as (keyof typeof careFields)[]).map((key) => (
                  <CaseInput key={key} id={key} label={careFields[key]} inputMode="numeric"
                    value={caseDetails.afiliado.hijos?.[key] ?? ''} error={errors['afiliado.hijos.' + key]}
                    onChange={(value) => {
                      changeAffiliate('hijos', {
                        nacidos: '', adoptados: '', con_discapacidad: '', con_auh: '',
                        ...caseDetails.afiliado.hijos,
                        [key]: value,
                      })
                      clearErrors('afiliado.hijos.' + key)
                    }} />
                ))}
              </div>
            </fieldset>
            </FoldedField>
          )}
          {/* Un borrador guardado antes de T-53 no tiene el campo. */}
          <OtherBenefitsField value={caseDetails.otras_prestaciones ?? ''} error={errors.otras_prestaciones}
            onChange={(value) => changeDetails('otras_prestaciones', value)} />
          {/* Zona austral (T-67): suma la bonificación de la Ley 19.485 al cobro del mes. Vacío no viaja. */}
          <FoldedField title="Zona austral"
            value={caseDetails.zona_austral ? `Reside en ${zonasAustrales[caseDetails.zona_austral as ZonaAustral]}` : 'No reside en la zona austral'}
            open={Boolean(caseDetails.zona_austral) || Boolean(errors.zona_austral)}>
            <div className={fieldGrid}>
              <CaseSelect<ZonaAustral | ''> id="zona_austral" label="Zona de residencia" options={zonasAustrales}
                emptyLabel="No reside en la zona austral" error={errors.zona_austral}
                hint="Suma la bonificación por zona austral (hoy, el 40 %) al cobro del mes. Iusia no verifica la residencia."
                value={caseDetails.zona_austral ?? ''} onChange={(value) => changeDetails('zona_austral', value || undefined)} />
            </div>
          </FoldedField>
        </>
      )}

      {step === 0.5 && hasRegimeStep && (
        <SpecialRegimeFields part="detalle" draft={regime} errors={errors} onChange={changeRegime} />
      )}

      {step === 1 && (
        <>
          {services.map((service, index) => (
            <fieldset key={service.id} className={rowBox}>
              <legend className="px-1 text-sm font-bold text-slate-700">Servicio {index + 1}</legend>
              <div className={fieldGrid}>
                <CaseInput id={'servicio-desde-' + service.id} label="Servicio desde" type="date" required
                  value={service.desde} error={errors['servicios.' + index + '.desde']} onChange={(desde) => changeService(index, { desde })} />
                <CaseInput id={'servicio-hasta-' + service.id} label="Servicio hasta" type="date" required
                  value={service.hasta} error={errors['servicios.' + index + '.hasta']} onChange={(hasta) => changeService(index, { hasta })} />
                <CaseSelect id={'servicio-tipo-' + service.id} label="Tipo de servicio" options={serviceTypes} required
                  value={service.tipo} onChange={(tipo) => changeService(index, { tipo })} />
                {(canUseDifferential || service.regimen_diferencial) && (
                  <CaseSelect<DifferentialRegime | ''> id={'servicio-regimen-' + service.id} label="Régimen del servicio" options={serviceRegimeOptions}
                    value={service.regimen_diferencial ?? ''} error={errors['servicios.' + index + '.regimen_diferencial']}
                    onChange={(value) => changeService(index, { regimen_diferencial: value || undefined })} />
                )}
                <label className="flex min-h-12 items-center gap-2 self-end">
                  <input name={'con-aportes-' + service.id} type="checkbox" checked={service.con_aportes}
                    className="size-5 accent-accent"
                    onChange={(event) => changeService(index, { con_aportes: event.target.checked })} />
                  Con aportes
                </label>
                <label className="flex min-h-12 items-center gap-2 self-end">
                  <input name={'moratoria-' + service.id} type="checkbox" checked={service.moratoria ?? false}
                    className="size-5 accent-accent"
                    onChange={(event) => changeService(index, {
                      moratoria: event.target.checked || undefined,
                      regimen_moratoria: undefined,
                    })} />
                  Por moratoria
                </label>
                {service.moratoria && (
                  <CaseSelect<keyof typeof moratoriumRegimes | ''> id={'servicio-moratoria-' + service.id} label="Régimen de la moratoria"
                    options={moratoriumRegimes} emptyLabel="Sin indicar" error={errors['servicios.' + index + '.regimen_moratoria']}
                    hint="Con un régimen, los meses cuentan solo para el requisito de servicios: no suman años a la PC ni a la PAP."
                    value={service.regimen_moratoria ?? ''} onChange={(value) => changeService(index, { regimen_moratoria: value || undefined })} />
                )}
              </div>
              <button type="button" className={secondaryButton + ' justify-self-start'}
                onClick={() => { setServices((rows) => rows.filter((row) => row.id !== service.id)); setErrors({}) }}
              >
                Quitar servicio {index + 1}
              </button>
            </fieldset>
          ))}
          <button type="button" className={secondaryButton + ' justify-self-start'}
            onClick={() => addRows([{ desde: '', hasta: '', tipo: 'dependencia', con_aportes: false }], setServices)}
          >
            Agregar servicio
          </button>
          <PlanillaInput id="csv-servicios" label="Elegir un archivo CSV de servicios"
            columns="Columnas: desde, hasta, tipo (dependencia o autónomo) y con aportes (sí o no); si hace falta, régimen diferencial y moratoria (sí o no)."
            example={'01/03/1990	31/12/1999	dependencia	sí'}
            onBusy={setBusy} onImport={(text) => addRows(importServiceRows(text), setServices)} />
          {canUseDifferential && differentialRegime && (
            <DifferentialActivityFields regime={differentialRegime} sex={caseDetails.afiliado.sexo}
              activities={regimeActivities} pending={catalog.isPending} failed={catalog.isError} onRetry={() => void catalog.refetch()}
              choice={activityChoice} error={errors.actividad_diferencial} onChoice={changeActivity}
            >
              {showThresholds && (
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-bold text-slate-700">Requisitos declarados · {differentialLabels[differentialRegime]}</legend>
                  <p className="mb-3 mt-0 text-sm text-slate-700">Ingresá la edad y los años de servicios que exige la norma de la actividad.</p>
                  <div className={fieldGrid}>
                    <CaseInput id="diferencial-edad" label="Edad exigida por el régimen" inputMode="numeric" required
                      value={thresholds.edad} error={errors['requisitos_diferenciales.edad']}
                      onChange={(value) => changeThreshold('edad', value)} />
                    <CaseInput id="diferencial-anios" label="Años de servicios exigidos" inputMode="numeric" required
                      value={thresholds.anios_servicios} error={errors['requisitos_diferenciales.anios_servicios']}
                      onChange={(value) => changeThreshold('anios_servicios', value)} />
                  </div>
                </fieldset>
              )}
              {showDeclaration && (
                <InsalubrityDeclarationFields folded={activityChoice === manualActivity} errors={errors} onChange={changeDeclaration}
                  rows={services.flatMap((service, index) => service.regimen_diferencial ? [{ index, id: service.id, service }] : [])} />
              )}
              {showRequestDate && (
                <div className={fieldGrid}>
                  <CaseInput id="fecha_solicitud" label="Fecha de la solicitud" type="date"
                    hint="Opcional. La ventana de meses termina en el cese o en la solicitud, la que dé más meses en el régimen."
                    value={requestDate} error={errors.fecha_solicitud}
                    onChange={(value) => { setRequestDate(value); clearErrors('fecha_solicitud') }} />
                </div>
              )}
            </DifferentialActivityFields>
          )}
        </>
      )}

      {step === 2 && (
        <>
          <fieldset className="min-w-0">
            <legend className="text-sm font-bold text-slate-700">Origen de los importes</legend>
            {([['mensual', 'Remuneraciones mensuales'], ['simulacion', 'Simular con promedio ya actualizado']] as const).map(([key, text]) => (
              <label key={key} className="flex min-h-12 items-center gap-2 font-medium">
                <input type="radio" name="modo" value={key} checked={mode === key} disabled={busy}
                  className="size-5 accent-accent" onChange={() => { setMode(key); setErrors({}) }} />
                {text}
              </label>
            ))}
          </fieldset>
          {mode === 'simulacion' ? (
            <CaseInput id="promedio_actualizado" label="Promedio actualizado" inputMode="decimal" required
              hint="Importe en pesos sin separador de miles. Admite coma o punto decimal."
              value={average} error={errors.promedio_actualizado}
              onChange={(value) => { setAverage(value); clearErrors('promedio_actualizado') }} />
          ) : (
            <>
              <fieldset className="min-w-0 grid gap-2">
                <legend className="text-sm font-bold text-slate-700">Criterio de los 120 meses (relación de dependencia)</legend>
                <label className="flex min-h-11 items-start gap-2 text-sm">
                  <input type="radio" name="modo_promedio" value="ultimas_120_remuneraciones"
                    checked={modoPromedio === 'ultimas_120_remuneraciones'} disabled={busy}
                    className="mt-0.5 size-5 shrink-0 accent-accent"
                    onChange={() => { setModoPromedio('ultimas_120_remuneraciones'); setErrors({}) }} />
                  <span>
                    <span className="font-medium">Últimas 120 remuneraciones efectivas (Decreto 679/95)</span>
                    <span className="block text-xs text-slate-600">Toma las últimas 120 remuneraciones cargadas hasta el cese, salteando meses sin aportes.</span>
                  </span>
                </label>
                <label className="flex min-h-11 items-start gap-2 text-sm">
                  <input type="radio" name="modo_promedio" value="ultimos_10_anios_calendario"
                    checked={modoPromedio === 'ultimos_10_anios_calendario'} disabled={busy}
                    className="mt-0.5 size-5 shrink-0 accent-accent"
                    onChange={() => { setModoPromedio('ultimos_10_anios_calendario'); setErrors({}) }} />
                  <span>
                    <span className="font-medium">Últimos 10 años calendario previos al cese</span>
                    <span className="block text-xs text-slate-600">Toma los 120 meses calendario previos a la fecha de cese e informa los meses vacíos sin computarlos.</span>
                  </span>
                </label>
              </fieldset>
              <p className="m-0 text-sm text-slate-700">
                Cargá remuneraciones sujetas a aportes sin aguinaldo para dependencia, y rentas de referencia de las categorías al cese para autónomos y monotributistas. Si faltan los importes, podés revisar primero los servicios.
              </p>
              <MonthlyLedger
                rows={payRows}
                errors={errors}
                errorPath="remuneraciones"
                idPrefix="remuneracion"
                text={remunerationText}
                hint="Importes en pesos, sin separador de miles."
                typeOptions={serviceTypes}
                onEdit={(id, change) => changePay(payRows.findIndex((row) => row.id === id), change as Parameters<typeof changePay>[1])}
                onRemove={(id) => { setPayRows((rows) => rows.filter((row) => row.id !== id)); setErrors({}) }}
                onRemoveAll={() => { setPayRows([]); setErrors({}) }}
              />
              <button type="button" className={secondaryButton + ' justify-self-start'}
                onClick={() => addRows([{ periodo: '', monto: '', tipo: 'dependencia' }], setPayRows)}
              >
                Agregar remuneración
              </button>
              <PlanillaInput id="csv-remuneraciones" label="Elegir un archivo CSV de remuneraciones"
                columns="Columnas: período, monto y, si hace falta, tipo (si falta, dependencia)."
                example={'10/2026	1.250.000,00'}
                onBusy={setBusy} onImport={(text) => addRows(importPayRows(text), setPayRows)} />
            </>
          )}
        </>
      )}

      {step === 3 && request && (
        <>
          <CaseReview request={request} />
          {canCompare && (
            <label className="flex min-h-12 items-center gap-3 rounded-md border border-slate-200 p-3 text-sm font-medium">
              <input type="checkbox" checked={compare} disabled={calculation.isPending}
                className="size-5 shrink-0 accent-accent" onChange={(event) => setCompare(event.target.checked)} />
              Comparar criterio oficial y judicial ISBIC con esta historia laboral
            </label>
          )}
          {apiEnv.mode === 'mock' && (
            <p className="callout-banner is-warning m-0">
              El servidor de demostración devuelve un ejemplo fijo para cualquier solicitud válida. Usá datos ficticios.
              {mockExample && ' ' + mockExampleNotes[mockExample]}
            </p>
          )}
          <div role="status" className={!calculationError ? 'sr-only' : isNoData(apiError) ? 'no-data-region' : 'callout-banner is-danger'}>
            {calculationError && isNoData(apiError) && (
              <NoDataNotice suggestion="Probá el modo simulación con el promedio actualizado, o revisá la fecha de cese y los períodos cargados.">
                <p className="m-0">{calculationError}</p>
              </NoDataNotice>
            )}
            {calculationError && !isNoData(apiError) && <p className="m-0 font-semibold">{calculationError}</p>}
            {/* Un detalle que repite el mensaje no se lista otra vez. */}
            {!!apiError?.detalles?.some(({ problema }) => problema !== apiError.mensaje) && (
              <ul className="m-0 grid gap-1 ps-5 break-words">
                {apiError.detalles.filter(({ problema }) => problema !== apiError.mensaje).map(({ campo, problema }, index) => (
                  <li key={index}>{fieldLabels[campo] ?? campo} · {problema}</li>
                ))}
              </ul>
            )}
            {ceseProblem && (
              <button type="button" className={secondaryButton + ' mt-2 justify-self-start'} onClick={() => {
                changeStep(0)
                // Después del cambio de paso: el error queda en el campo y el resumen recibe el foco.
                setErrors({ fecha_cese: ceseProblem })
                focusOnUpdate.current = 'errors'
              }}>
                Corregir la fecha de cese
              </button>
            )}
            <CodigoSolicitud error={apiError} />
          </div>
          {calculation.isPending && (
            <CalculatingState label="Calculando el haber inicial" />
          )}
        </>
      )}
      <div className="wizard-actions flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
        {step > 0 && (
          <button type="button" disabled={busy || calculation.isPending}
            className={secondaryButton + ' me-auto inline-flex items-center gap-2'} onClick={() => changeStep(order[stepIndex - 1])}>
            <ArrowLeft aria-hidden="true" size={16} /> Atrás
          </button>
        )}
        {step < 3 && (
          <button type="submit" disabled={busy} className={primaryButton}>
            {step === 2 ? 'Revisar solicitud' : 'Continuar'} <ArrowRight aria-hidden="true" size={16} />
          </button>
        )}
        {step === 3 && request && (
          <>
            <button type="button" className={secondaryButton + ' inline-flex items-center gap-2'} onClick={() => downloadRequest(request)}>
              <Download aria-hidden="true" size={16} /> Descargar solicitud JSON
            </button>
            <button type="submit" aria-disabled={calculation.isPending} className={primaryButton + ' aria-disabled:opacity-60'}>
              {calculation.isPending ? 'Calculando…' : 'Calcular haber inicial'} <ArrowRight aria-hidden="true" size={16} />
            </button>
          </>
        )}
      </div>
    </form>
  )
}
