import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Briefcase, Check, ChevronDown, Coins, Download, Plus, Search } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { ZodIssue } from 'zod'
import { apiEnv } from '../../api/client'
import { useLlegaPorCorregir } from '../../lib/corregir'
import { formatEnMoneda } from '../../lib/monedas'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { contar, formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { calculateInitial, initialExample, type InitialCalculation } from '../haber-inicial/initialCalculation'
import {
  averageModes, benefits, criteria, detailsSchema, normalizeServiceMoratoria, payDetailsSchema, prepareCase, serviceTypes,
  emptyCaseDetails, servicesSchema, solicitudRevisable, type CaseDetails, type CaseRequest, type PayInput, type ServiceInput,
} from './caseDraft'
import { ayudas } from './ayudas'
import { camposDeLaCarga, pasoDeLaCarga } from './camposDeLaCarga'
import { CaseInput, CaseSelect, FoldedField, PlanillaInput, secondaryButton } from './CaseFields'
import { activityLabels, differentialLabels, flightLabels, type DifferentialRegime } from './differentialRegime'
import { DifferentialSection } from './DifferentialSection'
import { differentialNote } from './differentialDraft'
import { useDifferentialDraft } from './useDifferentialDraft'
import { importPayRows, importServiceRows } from './historyCsv'
import { HistoryDocumentInput } from './HistoryDocumentInput'
import { CertificadoServicios, FuenteServicio, type CotejoServicios } from './CertificadoServicios'
import { MonedaDeLasAnteriores } from './MonedaDeLasAnteriores'
import { SicamServicios } from './SicamServicios'
import { conOrigen, resolverCertificado, siguienteDocumento } from './certificados'
import { moratoriumRegimes, zonasAustrales, type ZonaAustral } from './caseLabels'
import { ControlDeServicios } from './ControlDeServicios'
import { ServiceClassField } from './ServiceClassField'
import { ServiceFundField } from './ServiceFundField'
import { fundName } from './serviceFund'
import { ShellLink } from '../../components/layout/ShellLink'
import { controlarServicios, esTipoDeServicio } from './coberturaDeServicios'
import { pagosDeLaBase, tieneLasDosClases } from './dosPromedios'
import { PromedioAutonomoInput } from './PromedioAutonomoInput'
import { SpecialRegimeFields } from './SpecialRegimeFields'
import {
  baseModes, initialRegimeDraft, normalizeRegimeDraft, parseRegime, regimeLabels, scopeLabels,
  usesLimit, type RegimeDraft,
} from './specialRegime'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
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
import { erroresPorCampo } from '../../lib/erroresPorCampo'

/**
 * Los pasos de la carga (DESIGN.md §11.5). El del régimen especial (0.5) aparece solo cuando hace falta, entre los
 * datos y los servicios: los demás conservan su número, así un borrador guardado sigue en su paso.
 */
const stepLabels: Record<number, string> = { 0: 'Datos del caso', 0.5: 'Régimen', 1: 'Servicios', 2: 'Remuneraciones', 3: 'Revisión' }
const sexOptions = { mujer: 'Mujer', varon: 'Varón' }
/** Qué ejemplo del contrato devuelve Prism para la solicitud armada (`initialExample`). */
const mockExampleNotes = {
  jubilacion_ley_27675: 'Con la jubilación de la Ley 27.675, muestra el ejemplo de un varón de 52 años con 22 de servicios.',
  jubilacion_ley_27675_con_hijos: 'Con la jubilación de la Ley 27.675 y tareas de cuidado, muestra el ejemplo de una mujer con 18 años de servicios y dos hijos.',
  jubilacion_ley_27675_docente: 'Con la jubilación de la Ley 27.675 y un régimen especial, muestra el ejemplo de un docente de 52 años con 26 frente a alumnos.',
  caja_provincial: 'Con servicios en una caja provincial, muestra el ejemplo de 20 años en ANSES y 12 en la provincia.',
  caja_profesional: 'Con servicios en la caja de una profesión, muestra el ejemplo de 20 años en ANSES y 12 en esa caja.',
  regimen_docente: 'Con la remuneración del cargo al cese, muestra el ejemplo docente.',
  docente_con_compensacion: 'Con menos años docentes de los que pide la ley y sin otros servicios, muestra el ejemplo de un docente de 62 años con 24 docentes: la edad compensa el que falta.',
  docente_con_prorrateo: 'Con menos años docentes de los que pide la ley, muestra el ejemplo de 15 años docentes y 14 en un comercio.',
  docente_con_diferenciales: 'Con años docentes y servicios diferenciales, muestra el ejemplo de 12 años docentes, 10 en una mina y 8 en un comercio.',
  docente_por_el_regimen_general: 'Con menos de 10 años docentes, muestra el ejemplo de quien se jubila por el régimen general.',
  docente_con_bonificacion: 'Con años en educación especial, muestra el ejemplo de 23 años docentes que cuentan 25.',
  docente_con_deduccion: 'Con cargos, muestra el ejemplo docente con dos cargos al cese, que paga la deducción del art. 9 ap. 2.',
  docente_con_titulo: 'Con título de ejecución, muestra el ejemplo docente cuya sentencia excluye la deducción.',
  magistrado_por_cargos: 'Para magistratura y servicio exterior, muestra el ejemplo del magistrado con dos cargos y el límite del cargo.',
  magistrado_prorrata_tempore: 'Con menos de 10 años continuos o 15 discontinuos en el cargo, muestra el ejemplo del juez con 6 años de cámara, que cobra el suplemento a prorrata.',
  servicios_simultaneos: 'Con trabajo en dependencia y como autónomo, muestra el ejemplo de 24 meses con las dos actividades.',
  monedas_anteriores: 'Con sueldos anteriores a 1992 en su moneda, muestra el ejemplo de un varón de 65 años con siete meses en pesos ley, pesos argentinos, australes y pesos.',
  dos_promedios: 'Con un promedio en dependencia y otro de autónomo, muestra el ejemplo de un varón de 65 años con 36 años de servicios, los últimos dos también como autónomo.',
  universitaria_simultanea: 'Con simultaneidad, muestra el ejemplo de la profesora adjunta con 27 años simultáneos.',
  construccion_prorrateo_subsidiario: 'Con servicios en la construcción, muestra el ejemplo que no llega a los 144 meses de la ventana y se prorratea.',
  regimen_diferencial_rural: 'Para servicios rurales, muestra el ejemplo rural.',
  tareas_penosas_petrolero: 'Para petroleros y gasíferos, muestra el ejemplo del petrolero con 15 años en boca de pozo.',
  equivalencia_diferencial: 'Para petroleros sin servicios comunes, muestra el ejemplo de 30 años en boca de pozo, con los años equivalentes.',
  tareas_penosas_camionero_autonomo: 'Para camioneros autónomos, muestra el ejemplo del camionero con 20 años de actividad.',
  aeronavegante: 'Para aeronavegantes, muestra el ejemplo de 22 años de servicios y 7.750 horas de vuelo.',
  antartida: 'Para la Antártida, muestra el ejemplo de 18 años comunes y 6 en la Antártida, que valen doble.',
  dos_actividades_diferenciales: 'Con más de una actividad diferencial, muestra el ejemplo de 10 años como camionero y 10 en minas subterráneas.',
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

export interface WizardNavigationRequest {
  step: number
  fieldId?: string
  seq: number
}

export interface CaseDraftSnapshot {
  prestacion: CaseDetails['prestacion']
  criterio: CaseDetails['criterio_actualizacion']
  periodoAlta: string
  regimen: RegimeDraft['regimen']
  /** Los regímenes diferenciales de los servicios, sin repetir. */
  differential: DifferentialRegime[]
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
  const unique = <T,>(values: T[]) => [...new Set(values)]
  const differential = unique(request.servicios.flatMap(({ regimen_diferencial: regimen }) => regimen ?? []))
  const activities = unique([
    ...(request.actividad_diferencial ? [request.actividad_diferencial] : []),
    ...request.servicios.flatMap(({ actividad_diferencial: activity }) => activity ?? []),
  ])
  const flights = request.servicios.flatMap(({ horas_vuelo: hours }) => hours ?? [])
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
        Revisá los datos antes de calcular. Podés guardar una copia en tu equipo.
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
              ? 'Simulación · ' + formatPesos(request.promedio_actualizado) + (request.promedio_autonomo
                ? ' en dependencia y ' + formatPesos(request.promedio_autonomo) + ' como autónomo' : '')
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
        {differential.length > 0 && (
          <div>
            <dt className="text-sm text-slate-600">{differential.length === 1 ? 'Régimen diferencial' : 'Regímenes diferenciales'}</dt>
            {differential.map((regimen) => <dd key={regimen} className="m-0 font-medium">{differentialLabels[regimen]}</dd>)}
          </div>
        )}
        {activities.length > 0 && (
          <div>
            <dt className="text-sm text-slate-600">{activities.length === 1 ? 'Actividad del régimen' : 'Actividades de los servicios'}</dt>
            {activities.map((activity) => <dd key={activity} className="m-0 font-medium">{activityLabels[activity]}</dd>)}
          </div>
        )}
        {flights.length > 0 && (
          <div>
            <dt className="text-sm text-slate-600">Horas de vuelo</dt>
            {flights.map(({ categoria, horas }, index) => (
              <dd key={index} className="m-0 font-medium">
                <span className="tabular-amount">{formatDecimal(String(horas))}</span> · {flightLabels[categoria]}
              </dd>
            ))}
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
            <dt className="text-sm text-slate-600">Otras prestaciones declaradas para el bono y la evaluación de la PUAM</dt>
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
        <summary className="min-h-9 cursor-pointer font-medium">Revisar {contar(request.servicios.length, 'período', 'períodos')} de servicios</summary>
        <ul className="m-0 grid gap-2 ps-5 text-sm">
          {request.servicios.map((service, index) => (
            <li key={index}>
              {formatIsoDate(service.desde)} al {formatIsoDate(service.hasta)} · {serviceTypes[service.tipo]} · {service.con_aportes ? 'Con aportes' : 'Sin aportes'}
              {service.caja && ` · ${fundName(service.caja, service.caja_nombre)}`}
              {service.moratoria && ' · Por moratoria'}
              {service.moratoria && service.regimen_moratoria && ` (${moratoriumRegimes[service.regimen_moratoria]})`}
              {service.regimen_diferencial && ' · '
                + (service.actividad_diferencial ? activityLabels[service.actividad_diferencial] : differentialLabels[service.regimen_diferencial])}
              {service.regimen_especial && ` · ${regimeLabels[service.regimen_especial]}${service.frente_a_alumnos ? ' (frente a alumnos)' : ''}`}
              {service.declaracion_insalubridad && ` · Declarado insalubre el ${formatIsoDate(service.declaracion_insalubridad.fecha)}`}
            </li>
          ))}
        </ul>
      </details>
      {request.remuneraciones && (
        <details>
          <summary className="min-h-9 cursor-pointer font-medium">Revisar {contar(request.remuneraciones.length, 'remuneración', 'remuneraciones')}</summary>
          <ul className="m-0 grid gap-2 ps-5 text-sm">
            {request.remuneraciones.map((pay, index) => (
              <li key={index}>
                {formatPeriodo(pay.periodo)} · {serviceTypes[pay.tipo ?? 'dependencia']} · <span className="tabular-amount whitespace-nowrap">{formatEnMoneda(pay.monto, pay.moneda)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Los campos que el motor puede señalar, con el nombre que tienen en la carga si no es el general. */
const fieldLabels: Record<string, string> = {
  fecha_cese: 'Fecha de cese',
  periodo_alta: 'Período de alta',
}

export function CaseWizard({
  onCalculated,
  onSnapshotChange,
  navigationRequest,
}: {
  onCalculated: (calculation: InitialCalculation) => void
  onSnapshotChange?: (snapshot: CaseDraftSnapshot) => void
  navigationRequest?: WizardNavigationRequest
}) {
  const navigate = useNavigate()
  // El borrador vive en el caso (lib/caso): volver a la carga desde un resultado no borra nada (DESIGN.md §3.2).
  const [storedStep, setStep] = useCaseField('carga.paso', 0)
  const [direction, setDirection] = useState<'forward' | 'back'>()
  const [caseDetails, setCaseDetails] = useCaseField<CaseDetails>('carga.datos', emptyCaseDetails)
  const [storedRegime, setRegime] = useCaseField('carga.regimen', initialRegimeDraft)
  const regime = normalizeRegimeDraft(storedRegime)
  const [services, setServices] = useCaseField<Row<ServiceInput>[]>('carga.servicios', [])
  const [requestDate, setRequestDate] = useCaseField('carga.fechaSolicitud', '')
  const [payRows, setPayRows] = useCaseField<Row<PayInput>[]>('carga.remuneraciones', [])
  const [mode, setMode] = useCaseField<'mensual' | 'simulacion'>('carga.modo', 'mensual')
  const [modoPromedio, setModoPromedio] = useCaseField<'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'>('carga.modo_promedio', 'ultimas_120_remuneraciones')
  const [average, setAverage] = useCaseField('carga.promedio', '')
  const [selfEmployedAverage, setSelfEmployedAverage] = useCaseField('carga.promedio_autonomo', '')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [servicesOpen, setServicesOpen] = useState(false)
  const [serviceFilter, setServiceFilter] = useState<'todos' | 'con_aportes' | 'sin_aportes' | 'especiales'>('todos')
  const [paysOpen, setPaysOpen] = useState(false)
  const [payFilter, setPayFilter] = useState('')
  const [savedRequest, setRequest] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const revisable = solicitudRevisable(savedRequest)
  const request = revisable?.servicios.some((service) => !service.moratoria && service.regimen_moratoria)
    ? { ...revisable, servicios: revisable.servicios.map(normalizeServiceMoratoria) }
    : revisable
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
  const pendingFieldFocus = useRef<string | undefined>(undefined)
  const lastNavSeq = useRef(0)
  const isLey27675 = caseDetails.prestacion === 'jubilacion_ley_27675'
  // La Ley 27.675 también admite el suplemento de un régimen especial (Res. SSS 42/2022 art. 3, contrato T-178).
  const showRegime = caseDetails.prestacion === 'jubilacion_ordinaria' || isLey27675
  const hasRegimeStep = showRegime && regime.regimen !== 'general'
  const order = hasRegimeStep ? [0, 0.5, 1, 2, 3] : [0, 1, 2, 3]
  // Si el régimen volvió al general estando en su paso, la carga sigue en los datos del caso.
  const availableStep = order.includes(storedStep) ? storedStep : Math.floor(storedStep)
  // Un caso antiguo puede apuntar a Revisión sin solicitud. Conservá el borrador y volvé a validarlo.
  const step = availableStep === 3 && !request ? 0 : availableStep
  const stepIndex = order.indexOf(step)
  const bothKinds = tieneLasDosClases(services)
  const inferredMaxStep = request
    ? 3
    : payRows.length > 0 || average.trim() !== ''
      ? 2
      : services.length > 0
        ? 1
        : 0
  const [maxVisitedStep, setMaxVisitedStep] = useState(() => Math.max(step, inferredMaxStep))
  const effectiveMaxStep = Math.max(maxVisitedStep, step, inferredMaxStep)
  // Solo ahí un régimen diferencial baja la edad y los años; en las demás, sus servicios cuentan como comunes (T-166).
  const appliesDifferential = caseDetails.prestacion === 'jubilacion_ordinaria' && regime.regimen === 'general'
  const differential = useDifferentialDraft({ services, changeService, proratesAll: appliesDifferential })
  const hasDifferential = differential.regimes.length > 0
  const differentialKey = differential.regimes.join()
  const mockExample = request && initialExample(request)
  const showCare = ((appliesDifferential && !hasDifferential) || isLey27675) && caseDetails.afiliado.sexo === 'mujer'
  const emptyCase = services.length === 0 && payRows.length === 0 && !caseDetails.periodo_alta && !caseDetails.fecha_cese
  const hasServiceErrors = Object.keys(errors).some((key) => key.startsWith('servicios.'))
  const hasPayErrors = Object.keys(errors).some((key) => key.startsWith('remuneraciones.'))
  const showServicesList = servicesOpen || services.length <= 2 || hasServiceErrors
  const showPaysList = paysOpen || payRows.length <= 3 || hasPayErrors

  const servicesOverview = useMemo(() => {
    const validDates = services.flatMap((s) => [s.desde, s.hasta]).filter(Boolean).sort()
    const conAportes = services.filter((s) => s.con_aportes).length
    const sinAportes = services.length - conAportes
    const moratorias = services.filter((s) => s.moratoria).length
    const diferenciales = services.filter((s) => Boolean(s.regimen_diferencial)).length
    const especiales = services.filter((s) => Boolean(s.regimen_especial)).length
    return {
      rango: validDates.length > 1 ? `${formatIsoDate(validDates[0])} al ${formatIsoDate(validDates[validDates.length - 1])}` : undefined,
      conAportes,
      sinAportes,
      moratorias,
      diferenciales,
      especiales,
    }
  }, [services])

  const paysOverview = useMemo(() => {
    const validPeriods = payRows.map((p) => p.periodo).filter(Boolean).sort()
    const conSac = payRows.filter((p) => Boolean(p.sac)).length
    return {
      rango: validPeriods.length > 1
        ? `${formatPeriodo(validPeriods[0])} a ${formatPeriodo(validPeriods[validPeriods.length - 1])}`
        : validPeriods.length === 1
          ? formatPeriodo(validPeriods[0])
          : undefined,
      conSac,
    }
  }, [payRows])

  // E2-05: qué meses cubren los servicios y qué importes faltan. Antes de llegar a Remuneraciones todavía no falta
  // ninguno, y en la simulación no se cargan.
  const esperaImportes = mode !== 'simulacion' && (payRows.length > 0 || effectiveMaxStep >= 2)
  const control = useMemo(
    () => controlarServicios(services, esperaImportes ? payRows : undefined, caseDetails.fecha_cese, modoPromedio),
    [services, payRows, esperaImportes, caseDetails.fecha_cese, modoPromedio],
  )

  const visibleServices = useMemo(() => {
    return services
      .map((service, index) => ({ service, index }))
      .filter(({ service }) => {
        if (hasServiceErrors || serviceFilter === 'todos') return true
        if (serviceFilter === 'con_aportes') return service.con_aportes
        if (serviceFilter === 'sin_aportes') return !service.con_aportes
        return Boolean(service.moratoria || service.regimen_diferencial)
      })
  }, [services, serviceFilter, hasServiceErrors])

  const visiblePayRows = useMemo(() => {
    const q = hasPayErrors ? '' : payFilter.trim().toLowerCase()
    if (!q) return payRows
    return payRows.filter((row) =>
      formatPeriodo(row.periodo).includes(q)
      || row.periodo.includes(q)
      || (row.tipo ?? 'dependencia').includes(q),
    )
  }, [payRows, payFilter, hasPayErrors])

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
      differential: differentialKey ? differentialKey.split(',') as DifferentialRegime[] : [],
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
    differentialKey,
    services.length,
    mode,
    average,
    payRows.length,
  ])

  useLayoutEffect(() => {
    const fieldId = pendingFieldFocus.current
    if (fieldId) {
      pendingFieldFocus.current = undefined
      focusOnUpdate.current = null
      const target = document.getElementById(fieldId)
      if (target) {
        target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        target.focus()
        return
      }
    }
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
    setMaxVisitedStep((current) => Math.max(current, next))
    setStep(next)
  }

  /** Vuelve al paso del dato que rechazó el motor y lo marca, también si el rechazo fue en otra pantalla. */
  function correctField(field: string, problem: string) {
    changeStep(pasoDeLaCarga(field))
    setErrors({ [field]: problem })
    focusOnUpdate.current = 'errors'
  }
  useLlegaPorCorregir(correctField)

  function showErrors(issues: ZodIssue[]) {
    focusOnUpdate.current = 'errors'
    setErrors(erroresPorCampo(issues))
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

  const cotejo: CotejoServicios = {
    filas: services,
    aplicar: (resolucion) => {
      const id = nextId.current
      setServices(resolverCertificado(services, resolucion, id))
      if (resolucion.accion === 'agregar') nextId.current++
      setServiceFilter('todos')
      setServicesOpen(true)
      if (resolucion.accion !== 'conservar') {
        setRequest(undefined)
        calculation.reset()
        setErrors({})
      }
    },
  }

  function agregarSicam(filas: ServiceInput[], resumen: string) {
    if (filas.length === 0) return
    addRows(filas, setServices)
    setServiceFilter('todos')
    setServicesOpen(true)
    setLastImport(resumen)
    setRequest(undefined)
    calculation.reset()
    setErrors({})
  }

  function addRows<T extends object>(rows: T[], setRows: (action: (previous: Row<T>[]) => Row<T>[]) => void) {
    const additions = rows.map((row) => ({ ...row, id: nextId.current++ }))
    setRows((previous) => [...previous, ...additions])
    clearErrors('servicios')
    return additions.length
  }

  function changeService(index: number, change: Partial<ServiceInput>) {
    setServices((rows) => rows.map((row, i) => i === index ? { ...row, ...change } : row))
    clearErrorTrees(
      ...Object.keys(change).map((key) => 'servicios.' + index + '.' + key), 'servicios.' + index + '.hasta',
      // La moratoria y el tipo cambian lo que se le exige al régimen del servicio.
      'servicios.' + index + '.regimen_diferencial', 'servicios.' + index + '.regimen_especial',
      'servicios.' + index + '.caja', 'servicios.' + index + '.caja_nombre',
      ...('regimen_diferencial' in change ? ['actividad_diferencial', 'fecha_solicitud', 'requisitos_diferenciales'] : []),
    )
    if ('regimen_diferencial' in change) clearErrors('servicios')
  }

  function changePay(index: number, change: Partial<PayInput>) {
    setPayRows((rows) => rows.map((row, i) => i === index ? { ...row, ...change } : row))
    clearErrors(...Object.keys(change).map((key) => 'remuneraciones.' + index + '.' + key))
  }

  function validateThroughStep(checkUntilStep: number) {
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
    const validatesRegimeNow = showRegime && (checkUntilStep > 0 || !hasRegimeStep)
    const validatedRegime = parseRegime(validatesRegimeNow ? regime : initialRegimeDraft, details.data?.fecha_cese)
    if (!details.success || !validatedRegime.success) {
      showErrors([
        ...(!details.success ? details.error.issues : []),
        ...(!validatedRegime.success ? validatedRegime.issues : []),
      ])
      return false
    }
    if (checkUntilStep >= 1) {
      const choiceIssues = differential.choiceIssues(details.data.afiliado.sexo)
      if (choiceIssues.length > 0) {
        showErrors(choiceIssues)
        return false
      }
      const parsedServices = servicesSchema.safeParse({
        ...differential.payload(),
        fecha_solicitud: differential.showsRequestDate && requestDate ? requestDate : undefined,
      })
      const modalityIssues = differential.modalityIssues()
      if (!parsedServices.success || modalityIssues.length > 0) {
        showErrors([...parsedServices.error?.issues ?? [], ...modalityIssues])
        return false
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
        return false
      }
      if (checkUntilStep >= 2) {
        const pay = payDetailsSchema.safeParse(pagosDeLaBase({
          modo: mode, modoPromedio, promedio: average, promedioAutonomo: selfEmployedAverage, remuneraciones: payRows,
        }, services))
        if (!pay.success) {
          showErrors(pay.error.issues)
          return false
        }
        setRequest(prepareCase(details.data, parsedServices.data, pay.data, validatedRegime.data))
      }
    }
    return true
  }

  function jumpToStep(target: number, fieldId?: string) {
    if (busy || calculation.isPending) return
    if (!order.includes(target)) return
    if (target === step) {
      if (fieldId) {
        const el = document.getElementById(fieldId)
        el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        el?.focus()
      }
      return
    }
    if (target < step) {
      pendingFieldFocus.current = fieldId
      changeStep(target)
      return
    }
    const nextStep = order[stepIndex + 1]
    // Un paso más adelante del que sigue: avanza hasta donde se puede y, si falta algo, dice qué (E1-07).
    if (target > effectiveMaxStep && target !== nextStep) {
      if (validateThroughStep(step)) changeStep(nextStep)
      return
    }
    const checkUntil = Math.max(step, order[order.indexOf(target) - 1] ?? step)
    if (!validateThroughStep(checkUntil)) return
    pendingFieldFocus.current = fieldId
    changeStep(target)
  }

  useEffect(() => {
    if (!navigationRequest || navigationRequest.seq === lastNavSeq.current) return
    lastNavSeq.current = navigationRequest.seq
    jumpToStep(navigationRequest.step, navigationRequest.fieldId)
  })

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
    if (!validateThroughStep(step)) return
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
        style={{ '--step-ratio': `${(stepIndex + 1) / order.length}` } as CSSProperties}
      >
        <span aria-hidden="true" className="wizard-steps-fill" />
        <span aria-hidden="true" className="wizard-steps-slider" />
        <ol role="list" aria-label="Pasos de carga" className="wizard-steps">
          {order.map((position, index) => {
            const isCurrent = position === step
            const isComplete = position < step
            const nextStep = order[stepIndex + 1]
            const canClick = !busy && !calculation.isPending && !isCurrent && (position < step || position === nextStep || position <= effectiveMaxStep)
            return (
              <li
                key={position}
                aria-current={isCurrent ? 'step' : undefined}
                className={isComplete ? 'wizard-step is-complete' : isCurrent ? 'wizard-step' : canClick ? 'wizard-step is-reachable' : 'wizard-step'}
              >
                <button
                  type="button"
                  disabled={busy || calculation.isPending}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="wizard-step-btn"
                  onClick={() => { if (!isCurrent) jumpToStep(position) }}
                >
                  <span className="wizard-step-number" aria-hidden="true" data-pluma={isComplete ? 'tilda' : undefined}>
                    {isComplete ? <Check size={14} strokeWidth={2.5} /> : index + 1}
                  </span>
                  <span className="wizard-step-label">
                    {stepLabels[position]}
                    {isComplete && <span className="sr-only">, completo</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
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
          cotejo={cotejo}
          onSicam={agregarSicam}
          destacado={step === 0 && emptyCase}
          compacto={!(step === 0 && emptyCase)}
          abierto={wantsImport}
          resumen={lastImport}
          actual={{ nombre: caseName ?? session.casoAbierto?.nombre, cese: caseDetails.fecha_cese || undefined }}
          onAdd={(importedServices, importedPayments, { nombre, cese }) => {
            if (importedServices.length > 0) addRows(importedServices, setServices)
            if (importedPayments.length > 0) {
              addRows(importedPayments, setPayRows)
              setMode('mensual')
            }
            if (cese) {
              setCaseDetails((current) => ({ ...current, fecha_cese: cese }))
              clearErrors('fecha_cese')
            }
            if (nombre) setCaseName(nombre)
            setLastImport(`Importaste ${importedServices.length} ${importedServices.length === 1 ? 'servicio' : 'servicios'} y ${importedPayments.length} ${importedPayments.length === 1 ? 'remuneración' : 'remuneraciones'}.`)
            setRequest(undefined)
          }}
        />
      )}

      {step === 0 && (
        <>
          {/* Primero la persona y sus fechas, que es lo que se tiene a mano; el criterio, al final. */}
          <div className="grid gap-5" data-guia="datos">
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-bold text-slate-700">Datos del afiliado</legend>
            <div className={fieldGrid}>
              <CaseSelect id="sexo" label="Sexo a efectos del régimen" options={sexOptions} emptyLabel="Seleccioná una opción" required ayuda={ayudas.sexo}
                value={caseDetails.afiliado.sexo} error={errors['afiliado.sexo']} onChange={(value) => changeAffiliate('sexo', value)} />
              <CaseInput id="fecha_nacimiento" label="Fecha de nacimiento" type="date" required
                value={caseDetails.afiliado.fecha_nacimiento} error={errors['afiliado.fecha_nacimiento']}
                onChange={(value) => changeAffiliate('fecha_nacimiento', value)} />
            </div>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-3 text-sm font-bold text-slate-700">Prestación y fechas</legend>
            <div className={fieldGrid}>
              <CaseSelect id="prestacion" label="Prestación" options={benefits} required ayuda={ayudas.prestacion}
                hint={isLey27675 ? 'Pide 50 años de edad, 20 de servicios y 10 desde el diagnóstico. El haber es el general; con un régimen especial suma su suplemento.' : undefined}
                value={caseDetails.prestacion} onChange={changeBenefit} />
              <CaseInput id="fecha_cese" label="Fecha de cese" type="date" required ayuda={ayudas.fechaCese}
                value={caseDetails.fecha_cese} error={errors.fecha_cese} onChange={(value) => changeDetails('fecha_cese', value)} />
              <CaseInput id="periodo_alta" label="Período de alta" type="month" required ayuda={ayudas.periodoAlta}
                value={caseDetails.periodo_alta} error={errors.periodo_alta} onChange={(value) => changeDetails('periodo_alta', value)} />
              <CaseSelect id="criterio_actualizacion" label="Criterio de actualización" options={criteria} required ayuda={ayudas.criterio}
                value={caseDetails.criterio_actualizacion} onChange={(value) => changeDetails('criterio_actualizacion', value)} />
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
          </div>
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
          <OtherBenefitsField consultaPuam value={caseDetails.otras_prestaciones ?? ''} error={errors.otras_prestaciones}
            onChange={(value) => changeDetails('otras_prestaciones', value)} />
          {/* Zona austral (T-67): suma la bonificación de la Ley 19.485 al cobro del mes. Vacío no viaja. */}
          <FoldedField title="Zona austral"
            value={caseDetails.zona_austral ? `Reside en ${zonasAustrales[caseDetails.zona_austral as ZonaAustral]}` : 'No reside en la zona austral'}
            open={Boolean(caseDetails.zona_austral) || Boolean(errors.zona_austral)}>
            <div className={fieldGrid}>
              <CaseSelect<ZonaAustral | ''> id="zona_austral" label="Zona de residencia" options={zonasAustrales}
                emptyLabel="No reside en la zona austral" error={errors.zona_austral}
                hint="Suma el 40 % al cobro del mes (Ley 19.485)."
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
          {services.length > 0 ? (
            <section className="wizard-collection-panel" data-guia="servicios" data-open={showServicesList || undefined} aria-label="Servicios cargados">
              <div className="wizard-collection-head">
                <div className="wizard-collection-info">
                  <span className="surface-icon"><Briefcase aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                  <div className="grid min-w-0 gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-sm font-bold text-slate-950">
                        Servicios cargados ({services.length})
                      </h3>
                      {servicesOverview.rango && (
                        <span className="text-xs text-slate-600 tabular-amount">{servicesOverview.rango}</span>
                      )}
                    </div>
                    <div className="wizard-collection-chips">
                      <span className="wizard-chip is-positive">{servicesOverview.conAportes} con aportes</span>
                      {servicesOverview.sinAportes > 0 && (
                        <span className="wizard-chip is-warning">{servicesOverview.sinAportes} sin aportes</span>
                      )}
                      {servicesOverview.moratorias > 0 && (
                        <span className="wizard-chip">{servicesOverview.moratorias} moratoria</span>
                      )}
                      {servicesOverview.diferenciales > 0 && (
                        <span className="wizard-chip">{servicesOverview.diferenciales} diferencial</span>
                      )}
                      {servicesOverview.especiales > 0 && (
                        <span className="wizard-chip">{servicesOverview.especiales} de un régimen especial</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="wizard-collection-actions">
                  <button
                    type="button"
                    className={secondaryButton + ' inline-flex items-center gap-1.5'}
                    data-guia="sumar-servicio"
                    onClick={() => {
                      addRows([conOrigen({ desde: '', hasta: '', tipo: 'dependencia', con_aportes: true }, { fuente: 'manual' })], setServices)
                      setServiceFilter('todos')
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
                  {services.length > 4 && !hasServiceErrors && (
                    <div className="wizard-collection-filters" role="group" aria-label="Filtrar servicios">
                      {([
                        ['todos', `Todos (${services.length})`],
                        ['con_aportes', `Con aportes (${servicesOverview.conAportes})`],
                        ...(servicesOverview.sinAportes > 0 ? [['sin_aportes', `Sin aportes (${servicesOverview.sinAportes})`]] : []),
                        ...((servicesOverview.moratorias + servicesOverview.diferenciales) > 0
                          ? [['especiales', 'Moratoria / Diferencial']]
                          : []),
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          className="wizard-filter-pill"
                          aria-pressed={serviceFilter === key}
                          onClick={() => setServiceFilter(key as typeof serviceFilter)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="wizard-collection-scroll">
                    {visibleServices.map(({ service, index }) => (
                      <fieldset key={service.id} className={rowBox}>
                        <legend className="px-1 text-sm font-bold text-slate-700">Servicio {index + 1}</legend>
                        <FuenteServicio servicio={service} />
                        <div className={fieldGrid}>
                          <CaseInput id={'servicio-desde-' + service.id} label="Servicio desde" type="date" required
                            value={service.desde} error={errors['servicios.' + index + '.desde']} onChange={(desde) => changeService(index, { desde })} />
                          <CaseInput id={'servicio-hasta-' + service.id} label="Servicio hasta" type="date" required
                            value={service.hasta} error={errors['servicios.' + index + '.hasta']} onChange={(hasta) => changeService(index, { hasta })} />
                          <CaseSelect id={'servicio-tipo-' + service.id} label="Tipo de servicio" options={serviceTypes} required
                            value={esTipoDeServicio(service.tipo) ? service.tipo : ''}
                            emptyLabel={esTipoDeServicio(service.tipo) ? undefined : 'Elegí el tipo de servicio'}
                            error={errors['servicios.' + index + '.tipo']} onChange={(tipo) => changeService(index, { tipo })} />
                          <ServiceFundField id={'servicio-caja-' + service.id} service={service} errors={errors} path={'servicios.' + index}
                            onChange={(change) => changeService(index, change)} />
                          <ServiceClassField id={'servicio-regimen-' + service.id} service={service} errors={errors} path={'servicios.' + index}
                            onChange={(change) => changeService(index, change)} />
                          <label className="flex min-h-12 items-center gap-2 self-end">
                            <input name={'con-aportes-' + service.id} type="checkbox" checked={service.con_aportes}
                              aria-labelledby={'con-aportes-nombre-' + service.id} aria-describedby={service.con_aportes ? undefined : 'con-aportes-ayuda-' + service.id}
                              className="size-5 accent-accent"
                              onChange={(event) => changeService(index, { con_aportes: event.target.checked })} />
                            <span>
                              <span id={'con-aportes-nombre-' + service.id}>Con aportes</span>
                              {!service.con_aportes && <span id={'con-aportes-ayuda-' + service.id} className="block text-xs text-slate-600">Sin aportes, no suma años.</span>}
                            </span>
                          </label>
                          {!service.caja && (
                            <label className="flex min-h-12 items-center gap-2 self-end">
                              <input name={'moratoria-' + service.id} type="checkbox" checked={service.moratoria ?? false}
                                className="size-5 accent-accent"
                                onChange={(event) => changeService(index, {
                                  moratoria: event.target.checked || undefined,
                                  regimen_moratoria: undefined,
                                })} />
                              Por moratoria
                            </label>
                          )}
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
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <div className="justify-self-start" data-guia="servicios">
            <button type="button" className={secondaryButton + ' inline-flex items-center gap-2'} data-guia="sumar-servicio"
              onClick={() => {
                addRows([conOrigen({ desde: '', hasta: '', tipo: 'dependencia', con_aportes: true }, { fuente: 'manual' })], setServices)
                setServicesOpen(true)
              }}
            >
              <Plus aria-hidden="true" size={16} /> Agregar servicio
            </button>
            </div>
          )}
          <ControlDeServicios control={control} onCargarImportes={() => changeStep(2)} />
          {/* Después de los servicios: son otras maneras de sumarlos, para cuando la Historia Laboral no alcanza. */}
          <CertificadoServicios cotejo={cotejo} disabled={busy || calculation.isPending} />
          <SicamServicios servicios={services} remuneraciones={payRows} disabled={busy || calculation.isPending} onAgregar={agregarSicam} />
          <PlanillaInput id="csv-servicios" label="Elegir un archivo CSV de servicios"
            columns="Columnas: desde, hasta, tipo (dependencia o autónomo) y con aportes (sí o no); si hace falta, régimen diferencial y moratoria (sí o no)."
            example={'01/03/1990	31/12/1999	dependencia	sí'}
            onBusy={setBusy} onImport={(text) => {
              const documento = siguienteDocumento(services)
              const count = addRows(importServiceRows(text).map((s) => conOrigen(s, { fuente: 'planilla', documento })), setServices)
              if (count > 0 && count <= 2) setServicesOpen(true)
              return count
            }} />
          {hasDifferential && (
            <DifferentialSection note={differentialNote(caseDetails.prestacion, regime.regimen)} draft={differential} sex={caseDetails.afiliado.sexo} errors={errors} clearErrors={clearErrorTrees}
              requestDate={requestDate} onService={changeService} onRequestDate={setRequestDate} />
          )}
        </>
      )}

      {step === 2 && (
        <>
          <fieldset className="min-w-0 grid gap-2" data-guia="importes">
            <legend className="text-sm font-bold text-slate-700">Origen de los importes</legend>
            <div className="wizard-radio-grid">
              {([
                ['mensual', 'Remuneraciones mensuales', 'El cálculo completo, con los sueldos de cada mes.'],
                ['simulacion', 'Simular con promedio ya actualizado', 'Una estimación rápida, con un solo importe.'],
              ] as const).map(([key, text, detalle]) => (
                <label key={key} className="wizard-radio-card items-start" data-activo={mode === key || undefined}>
                  <input type="radio" name="modo" value={key} checked={mode === key} disabled={busy}
                    aria-labelledby={`modo-${key}-nombre`} aria-describedby={`modo-${key}-detalle`}
                    className="mt-0.5 size-4.5 shrink-0 accent-accent" onChange={() => { setMode(key); setErrors({}) }} />
                  <span>
                    <span id={`modo-${key}-nombre`} className="font-medium text-slate-900">{text}</span>
                    <span id={`modo-${key}-detalle`} className="block text-xs text-slate-600">{detalle}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {mode === 'simulacion' ? (
            <div className={`grid items-start gap-4${bothKinds ? ' sm:grid-cols-2' : ''}`} data-guia="promedio">
              <CaseInput id="promedio_actualizado" label={bothKinds ? 'Promedio en dependencia' : 'Promedio actualizado'}
                inputMode="decimal" required ayuda={ayudas.promedio}
                hint={`${bothKinds ? 'Ya actualizado al cese. ' : ''}Importe en pesos sin separador de miles. Admite coma o punto decimal.`}
                value={average} error={errors.promedio_actualizado}
                onChange={(value) => { setAverage(value); clearErrors('promedio_actualizado') }} />
              {bothKinds && (
                <PromedioAutonomoInput id="promedio_autonomo" value={selfEmployedAverage} error={errors.promedio_autonomo}
                  onChange={(value) => { setSelfEmployedAverage(value); clearErrors('promedio_autonomo') }} />
              )}
            </div>
          ) : (
            <>
              <fieldset className="min-w-0 grid gap-2">
                <legend className="text-sm font-bold text-slate-700">Criterio de los 120 meses (relación de dependencia)</legend>
                <div className="wizard-radio-grid">
                  <label className="wizard-radio-card items-start" data-activo={modoPromedio === 'ultimas_120_remuneraciones' || undefined}>
                    <input type="radio" name="modo_promedio" value="ultimas_120_remuneraciones"
                      checked={modoPromedio === 'ultimas_120_remuneraciones'} disabled={busy}
                      className="mt-0.5 size-4.5 shrink-0 accent-accent"
                      onChange={() => { setModoPromedio('ultimas_120_remuneraciones'); setErrors({}) }} />
                    <span>
                      <span className="font-medium text-slate-900">Últimas 120 remuneraciones efectivas (Decreto 679/95)</span>
                      <span className="block text-xs text-slate-600">Saltea meses sin aportes desde la última remuneración.</span>
                    </span>
                  </label>
                  <label className="wizard-radio-card items-start" data-activo={modoPromedio === 'ultimos_10_anios_calendario' || undefined}>
                    <input type="radio" name="modo_promedio" value="ultimos_10_anios_calendario"
                      checked={modoPromedio === 'ultimos_10_anios_calendario'} disabled={busy}
                      className="mt-0.5 size-4.5 shrink-0 accent-accent"
                      onChange={() => { setModoPromedio('ultimos_10_anios_calendario'); setErrors({}) }} />
                    <span>
                      <span className="font-medium text-slate-900">Últimos 10 años calendario previos al cese</span>
                      <span className="block text-xs text-slate-600">Toma los últimos 10 años al cese; informa meses vacíos.</span>
                    </span>
                  </label>
                </div>
              </fieldset>
              <p className="m-0 text-sm text-slate-700">
                Remuneraciones mensuales sin aguinaldo para relación de dependencia, o categorías al cese para autónomos y monotributistas.
              </p>
              {payRows.length > 0 ? (
                <section className="wizard-collection-panel" data-open={showPaysList || undefined} aria-label="Remuneraciones cargadas">
                  <div className="wizard-collection-head">
                    <div className="wizard-collection-info">
                      <span className="surface-icon"><Coins aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                      <div className="grid min-w-0 gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="m-0 text-sm font-bold text-slate-950">
                            Remuneraciones cargadas ({payRows.length})
                          </h3>
                          {paysOverview.rango && (
                            <span className="text-xs text-slate-600 tabular-amount">{paysOverview.rango}</span>
                          )}
                        </div>
                        <div className="wizard-collection-chips">
                          <span className="wizard-chip is-positive">{contar(payRows.length, 'mes cargado', 'meses cargados')}</span>
                          {paysOverview.conSac > 0 && (
                            <span className="wizard-chip">{paysOverview.conSac} con S.A.C.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="wizard-collection-actions">
                      <button
                        type="button"
                        className={secondaryButton + ' inline-flex items-center gap-1.5'}
                        onClick={() => {
                          addRows([{ periodo: '', monto: '', tipo: 'dependencia' }], setPayRows)
                          setPayFilter('')
                          setPaysOpen(true)
                        }}
                      >
                        <Plus aria-hidden="true" size={15} /> Agregar remuneración
                      </button>
                      <button
                        type="button"
                        className="wizard-collection-toggle"
                        aria-expanded={showPaysList}
                        onClick={() => setPaysOpen(!showPaysList)}
                      >
                        <span>{showPaysList ? 'Ocultar remuneraciones' : `Mostrar remuneraciones (${payRows.length})`}</span>
                        <ChevronDown aria-hidden="true" size={16} className="wizard-collection-chevron" />
                      </button>
                    </div>
                  </div>

                  <div className="wizard-collection-collapse" data-open={showPaysList || undefined}>
                    <div className="wizard-collection-collapse-inner" inert={!showPaysList ? true : undefined}>
                      {payRows.length > 12 && !hasPayErrors && (
                        <div className="wizard-collection-filters">
                          <label className="historia-buscar">
                            <Search aria-hidden="true" size={14} className="text-slate-500" />
                            <input
                              type="search"
                              value={payFilter}
                              onChange={(event) => setPayFilter(event.target.value)}
                              placeholder="Filtrar por mes o año (ej. 2022)…"
                              aria-label="Filtrar remuneraciones cargadas"
                              className="wizard-control min-h-9 rounded-md border px-2.5 py-1 text-sm"
                            />
                          </label>
                        </div>
                      )}

                      <div className="wizard-collection-scroll">
                        <MonthlyLedger
                          rows={visiblePayRows}
                          errors={errors}
                          errorPath="remuneraciones"
                          idPrefix="remuneracion"
                          text={remunerationText}
                          hint="Importes sin separador de miles. Antes de 1992, cada fila dice su moneda."
                          typeOptions={serviceTypes}
                          withCurrency
                          onEdit={(id, change) => changePay(payRows.findIndex((row) => row.id === id), change as Parameters<typeof changePay>[1])}
                          onRemove={(id) => { setPayRows((rows) => rows.filter((row) => row.id !== id)); setErrors({}) }}
                          onRemoveAll={() => { setPayRows([]); setErrors({}) }}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
                  onClick={() => {
                    addRows([{ periodo: '', monto: '', tipo: 'dependencia' }], setPayRows)
                    setPaysOpen(true)
                  }}
                >
                  <Plus aria-hidden="true" size={16} /> Agregar remuneración
                </button>
              )}
              <MonedaDeLasAnteriores filas={payRows} disabled={busy} onChange={(filas) => { setPayRows(filas); setPaysOpen(true); setErrors({}) }} />
              {control && (control.rentasPendientes.length > 0 || control.remuneracionesPendientes.length > 0) && (
                <ControlDeServicios control={control} />
              )}
              <PlanillaInput id="csv-remuneraciones" label="Elegir un archivo CSV de remuneraciones"
                columns="Columnas: período, monto y, si hace falta, tipo (si falta, dependencia) y moneda (si falta, pesos)."
                example={'10/2026	1.250.000,00'}
                onBusy={setBusy} onImport={(text) => {
                  const count = addRows(importPayRows(text), setPayRows)
                  if (count > 0 && count <= 3) setPaysOpen(true)
                  return count
                }} />
            </>
          )}
        </>
      )}

      {step === 3 && request && (
        <>
          <CaseReview request={request} />
          <p className="m-0 text-sm text-slate-700">
            ¿No sabés qué régimen conviene?{' '}
            <ShellLink to="/encuadre" className="text-link font-semibold">Compará todas las vías con estos mismos datos</ShellLink>
          </p>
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
            {calculationError && !isNoData(apiError) && <p className="m-0 font-semibold">{mensajeLegible(calculationError)}</p>}
            {/* El motor dice qué dato corregir (T-64): vuelve al paso, con el aviso en el campo. */}
            <DatosRechazados error={apiError} nombres={fieldLabels} puedeCorregir={camposDeLaCarga} onCorregir={correctField} />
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
              <Download aria-hidden="true" size={16} /> Descargar solicitud
            </button>
            <button type="submit" data-guia="calcular" aria-disabled={calculation.isPending} className={primaryButton + ' aria-disabled:opacity-60'}>
              {calculation.isPending ? 'Calculando…' : 'Calcular haber inicial'} <ArrowRight aria-hidden="true" size={16} />
            </button>
          </>
        )}
      </div>
    </form>
  )
}
