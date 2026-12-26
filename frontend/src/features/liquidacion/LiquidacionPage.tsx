import { FileCheck2 } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { ShellLink } from '../../components/layout/ShellLink'
import { ResumenDeDatos } from '../traspasos/ResumenDeDatos'
import { paseDeBase, periodosDe, useTraspasos } from '../traspasos/registro'
import { useCaseField, useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import {
  borradorLiquidacionTieneDatos,
  firmaPropuestaLiquidacion,
  liquidacionCoincideConPropuesta,
  mismoMonto,
  propuestaLiquidacionDesdeCaso,
  propuestaLiquidacionDesdeHandoff,
  resumenBorradorLiquidacion,
  useResultadosDesactualizados,
  type LiquidacionHandoff,
  type PropuestaLiquidacion,
} from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados, OrigenDeBase, PropuestaDeBase } from '../../components/ui/PropuestaDeBase'
import { contar as contarFilas, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { apiClient, apiEnv } from '../../api/client'
import { CaseInput, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { ayudas } from '../caso/ayudas'
import { CompletarHaberes } from './CompletarHaberes'
import { completarCobrado, type FuenteDeCobros, type HaberesCobradosResultado } from './completarCobrado'
import { regimeLabels } from '../caso/specialRegime'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { CourtIntervals } from '../movilidad/CourtIntervals'
import { ResumenExcepciones } from '../movilidad/ResumenExcepciones'
import { resumenExcepcionesLiquidacion } from '../movilidad/excepcionesCalculo'
import { siguienteMes } from '../movilidad/tramosTimeline'
import { registrarCambioSupuesto, restaurarVersionSupuesto, type VersionSupuestos } from '../movilidad/versionesSupuestos'
import { useSession } from '../../lib/casos/session'
import { avisoDePago, cargoDelCese, leerRegimenMovil, regimenMovilVacio, useSerieDelCargo } from '../movilidad/regimenMovil'
import { RegimenMovilFields } from '../movilidad/RegimenMovilFields'
import { LiquidationResults } from './LiquidationResults'
import { PaymentLedger } from './PaymentLedger'
import { ReciboInput } from '../recibo/ReciboInput'
import { RecognizedPayments } from './RecognizedPayments'
import { AporteInssjpSelector, PagosACuenta } from './PagosYAporte'
import { ZonaAustralField } from '../garantias/ZonaAustralField'
import { AdicionalTituloFields } from '../intereses/AdicionalTituloFields'
import { adicionalVacio } from '../intereses/adicionalTitulo'
import { TasaInteresSelector } from '../intereses/TasaInteresSelector'
import { TASA_POR_DEFECTO, tasasInteres } from '../intereses/tasasInteres'
import { zonasAustrales } from '../caso/caseLabels'
import { usePreviousResult } from '../../lib/useChangedCells'
import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { origenEditado, type ProcedenciaCobro } from './procedenciaCobros'
import { advertenciasDuplicacionDescuentos, clasificarSerieCobros } from './serieCobros'
import type { CobroConfirmado } from '../recibo/loteRecibos'
import {
  importPayments, liquidacionVacia, liquidationExample, parseLiquidation, separateAmounts, sumarHaberes, ultimoMesPercibido,
  type LiquidationDraft, type LiquidationRequest, type LiquidationResult, type PaymentInput, type SeparateAmount,
} from './liquidationDraft'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { isNoData } from '../../lib/apiErrors'
import { useLlegaPorCorregir } from '../../lib/corregir'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { FormSteps } from '../../components/ui/FormSteps'
import { firstStepWithErrors } from '../../lib/formSteps'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type Draft = LiquidationDraft

/** «a», «a y b», «a, b y c». */
const enumerar = (partes: string[]) =>
  partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`

const checkbox = 'mt-0.5 size-5 shrink-0 accent-accent'

function sendLiquidation(body: LiquidationRequest) {
  // En la demostración, Prism elige el ejemplo del contrato que se parece a lo cargado (T-46).
  const example = apiEnv.mode === 'mock' ? liquidationExample(body) : undefined
  return apiClient.POST('/v1/liquidacion', { body, ...(example ? { headers: { Prefer: 'example=' + example } } : {}) })
}

function aplicarPropuestaLiquidacion(current: Draft, propuesta: PropuestaLiquidacion): Draft {
  return {
    ...current,
    haber_inicial_judicial: propuesta.haber_inicial_judicial,
    periodo_alta: propuesta.periodo_alta,
    tramos_sentencia: propuesta.tramos_sentencia
      ? propuesta.tramos_sentencia.map((interval, index) => ({ ...interval, id: index }))
      : current.tramos_sentencia,
    tope_declarado_inconstitucional: propuesta.tope_declarado_inconstitucional ?? current.tope_declarado_inconstitucional,
    fecha_reclamo: propuesta.fecha_reclamo ?? current.fecha_reclamo,
    fecha_liquidacion: propuesta.fecha_liquidacion ?? current.fecha_liquidacion,
    zona_austral: propuesta.zona_austral ?? current.zona_austral,
    minimo_garantizado: propuesta.minimo_garantizado ?? current.minimo_garantizado,
    // El haber que llega sin régimen se liquida con la movilidad general.
    especial: propuesta.regimen_especial ?? regimenMovilVacio,
    origen: { ...propuesta.origen, modificado: undefined },
  }
}

/** A qué paso pertenece cada campo: los errores llevan al primer paso que los tiene. */
const liquidationStepOf = (field: string) =>
  /^(periodo_alta|haber_inicial_judicial|fecha_reclamo|fecha_liquidacion|regimen_especial)(\.|$)/.test(field) ? 0
    : /^(tramos_sentencia|pagos_reconocidos|pagos_a_cuenta|aporte_inssjp|zona_austral|tasa|adicional_titulo)(\.|$)/.test(field) ? 2
      : 1

/** Los campos que el motor puede señalar y esta pantalla muestra (E1-07). */
const camposPropios = [
  'periodo_alta', 'haber_inicial_judicial', 'fecha_reclamo', 'fecha_liquidacion', 'cobrado', 'tramos_sentencia', 'pagos_reconocidos', 'pagos_a_cuenta',
  'zona_austral', 'regimen_especial',
]
const nombresPropios = { periodo_alta: 'Período de alta', haber_inicial_judicial: 'Haber inicial judicial' }

type SupuestosLiquidacion = Pick<
  Draft,
  | 'incluir_aguinaldo'
  | 'tope_declarado_inconstitucional'
  | 'minimo_garantizado'
  | 'tramos_sentencia'
  | 'registrar'
  | 'fallo_abarca_subsidios'
  | 'pagos_reconocidos'
  | 'pagos_a_cuenta'
  | 'aporte_inssjp'
  | 'tasa'
  | 'adicional'
  | 'zona_austral'
  | 'especial'
>

const CLAVES_SUPUESTOS_LIQUIDACION: readonly (keyof SupuestosLiquidacion)[] = [
  'incluir_aguinaldo', 'tope_declarado_inconstitucional', 'minimo_garantizado', 'tramos_sentencia',
  'registrar', 'fallo_abarca_subsidios', 'pagos_reconocidos', 'pagos_a_cuenta', 'aporte_inssjp',
  'tasa', 'adicional', 'zona_austral', 'especial',
]

const ETIQUETAS_SUPUESTOS_LIQUIDACION: Record<keyof SupuestosLiquidacion, string> = {
  incluir_aguinaldo: 'Aguinaldo (SAC)',
  tope_declarado_inconstitucional: 'Tope del haber máximo',
  minimo_garantizado: 'Haber mínimo garantizado',
  tramos_sentencia: 'Tramos de sentencia',
  registrar: 'Suplemento / subsidios',
  fallo_abarca_subsidios: 'Cómputo de subsidios',
  pagos_reconocidos: 'Pagos ya reconocidos',
  pagos_a_cuenta: 'Pagos a cuenta',
  aporte_inssjp: 'Aporte al INSSJP',
  tasa: 'Tasa de interés',
  adicional: 'Adicional de la sentencia',
  zona_austral: 'Zona austral',
  especial: 'Movilidad de régimen especial',
}

function supuestosDeLiquidacion(draft: Draft): SupuestosLiquidacion {
  return {
    incluir_aguinaldo: draft.incluir_aguinaldo ?? true,
    tope_declarado_inconstitucional: draft.tope_declarado_inconstitucional ?? false,
    minimo_garantizado: draft.minimo_garantizado ?? false,
    tramos_sentencia: draft.tramos_sentencia ?? [],
    registrar: draft.registrar ?? {},
    fallo_abarca_subsidios: draft.fallo_abarca_subsidios ?? false,
    pagos_reconocidos: draft.pagos_reconocidos ?? [],
    pagos_a_cuenta: draft.pagos_a_cuenta ?? [],
    aporte_inssjp: draft.aporte_inssjp ?? '',
    tasa: draft.tasa ?? TASA_POR_DEFECTO,
    adicional: draft.adicional ?? adicionalVacio,
    zona_austral: draft.zona_austral ?? '',
    especial: draft.especial ?? regimenMovilVacio,
  }
}

export function LiquidacionPage() {
  const { state, key: locationKey } = useLocation()
  const store = useCaseStore()
  const session = useSession()
  const autor = session.sesion?.usuario.nombre ?? 'Sesión actual'
  const { registrar: anotar, registros } = useTraspasos()
  const handoff = state as LiquidacionHandoff | null
  const desactualizados = useResultadosDesactualizados().filter((item) => item.etapa === 'liquidacion' || item.etapa === 'comparacion')
  const comparacionVencida = desactualizados.some((item) => item.etapa === 'comparacion')
  // El historial puede conservar el pase incluso después de editar la comparación.
  const pase = propuestaLiquidacionDesdeHandoff(handoff)
  const propuestaHandoff = comparacionVencida && pase?.origen.fuente === 'comparativo' ? undefined : pase
  // Borrador y resultado viven en el caso (DESIGN.md §3.2).
  const [draft, setDraft] = useCaseField<Draft>('liquidacion.borrador', liquidacionVacia)
  const [versiones, setVersiones] = useCaseField<VersionSupuestos<SupuestosLiquidacion>[]>('liquidacion.versiones', () => [])
  const [avisoRestauracion, setAvisoRestauracion] = useState('')
  const rondaNueva = useRef(true)
  const [serie, setSerie] = useSerieDelCargo()
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [saved, setSaved] = useCaseField<LiquidationResult | undefined>('liquidacion.resultado', undefined)
  // La solicitud va con el resultado: el caso guardado conserva las dos, tal como se enviaron y llegaron.
  const [, setSolicitud] = useCaseField<LiquidationRequest | undefined>('liquidacion.solicitud', undefined)
  const markStage = useMarkStage()
  const [reading, setReading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [descartada, setDescartada] = useState<string>()
  // Tres pasos (DESIGN.md §11.10): la sentencia, los haberes percibidos y los ajustes opcionales.
  const [step, setStep] = useCaseField('liquidacion.paso', 0)
  const validation = useRef<HTMLDivElement>(null)
  const nextId = useRef(Math.max(-1, ...draft.cobrado.map(({ id }) => id)) + 1)
  const appliedHandoff = useRef<string | null>(null)
  // El mes que pidió el comparativo se abre con el primer cálculo de esta llegada, no con los que siguen.
  const [mesAbierto, setMesAbierto] = useState<string>()
  const marcarMesAbierto = useCallback(() => setMesAbierto(locationKey), [locationKey])
  const propuestaCaso = propuestaLiquidacionDesdeCaso(store, comparacionVencida)
  const propuesta = propuestaHandoff ?? propuestaCaso
  const firmaPropuesta = propuesta ? firmaPropuestaLiquidacion(propuesta) : undefined
  const tieneDatos = borradorLiquidacionTieneDatos(draft)
  const coincide = propuesta ? liquidacionCoincideConPropuesta(draft, propuesta) : true
  const mostrarPropuesta = Boolean(propuesta && !coincide && descartada !== firmaPropuesta)
  const hayPropuestaDescartada = Boolean(propuesta && !coincide && descartada === firmaPropuesta)
  const pedido = useRef<Parameters<typeof sendLiquidation>[0]>(undefined)
  const calculation = useMutation({
    mutationFn: sendLiquidation,
    gcTime: 0,
    onSuccess: ({ data }, body) => {
      // Si mientras tanto se cambió un dato, esto ya no es lo que se pidió.
      if (!data || pedido.current !== body) return
      setSaved(data)
      setSolicitud(body)
      rondaNueva.current = true
      markStage('liquidacion', '/liquidacion', data.version_datos)
    },
  })
  const apiError = calculation.data?.error
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)

  // Desde Movilidad llegan el haber de la sentencia, el período de alta y los tramos; desde el comparativo, también
  // el tope y las fechas (DESIGN.md §3.6). Solo se aplica directo si Liquidación está vacía: si ya hay datos cargados,
  // se ofrece reemplazar mediante PropuestaDeBase sin sobrescribir en silencio.
  useEffect(() => {
    if (!propuestaHandoff || appliedHandoff.current === locationKey) return
    appliedHandoff.current = locationKey
    setDescartada(undefined)
    if (tieneDatos) return
    setDraft((current) => aplicarPropuestaLiquidacion(current, propuestaHandoff))
    anotar(paseDeBase(propuestaHandoff))
  }, [propuestaHandoff, locationKey, setDraft, tieneDatos, anotar])
  // «Tengo un recibo» llega al paso de los haberes: la sentencia se puede completar después.
  const desdeRecibo = Boolean(handoff?.recibo)
  useEffect(() => {
    if (desdeRecibo) setStep(1)
  }, [desdeRecibo, locationKey, setStep])
  const previousResult = usePreviousResult(result)
  const errorMessage = apiError?.mensaje ?? (calculation.isError || (calculation.isSuccess && !result)
    ? 'No pudimos obtener la liquidación. Verificá la conexión y volvé a intentar.'
    : undefined)

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    const claveSupuesto = CLAVES_SUPUESTOS_LIQUIDACION.find((clave) => clave in change)
    if (claveSupuesto) {
      const anterior = supuestosDeLiquidacion(draft)
      const actual = supuestosDeLiquidacion({ ...draft, ...change })
      const siguientes = registrarCambioSupuesto(versiones, {
        clave: claveSupuesto,
        resumenCambio: `Antes de cambiar «${ETIQUETAS_SUPUESTOS_LIQUIDACION[claveSupuesto]}»`,
        anterior,
        actual,
        autor,
        nuevaRonda: rondaNueva.current,
      })
      if (siguientes !== versiones) {
        setVersiones(siguientes)
        rondaNueva.current = false
        setAvisoRestauracion('')
      }
    }
    setDraft((previous) => {
      const next = { ...previous, ...change }
      if (previous.origen && ('haber_inicial_judicial' in change || 'periodo_alta' in change)) {
        const modificado = !mismoMonto(next.haber_inicial_judicial, previous.origen.haber) || next.periodo_alta !== previous.origen.periodo
        next.origen = { ...previous.origen, modificado: modificado || undefined }
      }
      return next
    })
    setErrors({})
    pedido.current = undefined
    calculation.reset()
    setSaved(undefined)
  }

  function restaurarVersion(id: number) {
    const restaurada = restaurarVersionSupuesto(versiones, id, { actual: supuestosDeLiquidacion(draft), autor })
    if (!restaurada) return
    setVersiones(restaurada.historial)
    setDraft((previous) => ({ ...previous, ...restaurada.datos }))
    setAvisoRestauracion('Se restauró la versión previa de los supuestos. Los haberes percibidos y las fechas se conservaron.')
    rondaNueva.current = true
    setErrors({})
    pedido.current = undefined
    calculation.reset()
    setSaved(undefined)
  }

  /** Va al paso del dato que rechazó el motor y lo marca, también si el rechazo fue en Comparar escenarios. */
  function corregir(campo: string, problema: string) {
    setStep(liquidationStepOf(campo))
    setErrors({ [campo]: problema })
  }
  useLlegaPorCorregir(corregir)

  function aplicarPropuesta() {
    if (!propuesta) return
    setDraft((current) => aplicarPropuestaLiquidacion(current, propuesta))
    anotar(paseDeBase(propuesta))
    setErrors({})
    setDescartada(undefined)
    pedido.current = undefined
    calculation.reset()
    setSaved(undefined)
    setStep(0)
  }

  function cancelarPropuesta() {
    if (firmaPropuesta) setDescartada(firmaPropuesta)
  }

  function addPayments(payments: PaymentInput[], fuente: 'manual' | 'planilla') {
    const procedencia: ProcedenciaCobro = { version: 1, fuente }
    if (fuente !== 'manual' && payments.length) anotar({
      destino: 'liquidacion', origen: 'Planilla', detalle: periodosDe(payments),
    })
    const rows = payments.map((payment) => ({ ...payment, id: nextId.current++, procedencia }))
    // Un CSV con suplemento o subsidios abre su columna: lo importado queda a la vista y viaja.
    const imported = separateAmounts.filter((key) => rows.some((row) => row[key] !== undefined))
    edit({
      cobrado: [...draft.cobrado, ...rows],
      ...(imported.length > 0 ? { registrar: { ...registrar, ...Object.fromEntries(imported.map((key) => [key, true])) } } : {}),
    })
    return rows.length
  }

  /** Los meses que armó la API: se suman a lo cargado y reemplazan las estimaciones anteriores. */
  function completarHaberes(resultado: HaberesCobradosResultado, fuente: FuenteDeCobros) {
    const { cobrado, agregadas } = completarCobrado(draft, resultado, fuente)
    nextId.current = Math.max(nextId.current, ...cobrado.map(({ id }) => id + 1))
    edit({ cobrado })
    if (agregadas.length > 0) anotar({
      destino: 'liquidacion',
      origen: fuente === 'alta' ? 'Estimación desde el haber del alta' : 'Estimación desde lo cobrado',
      detalle: periodosDe(agregadas), versionDatos: resultado.version_datos,
    })
    return agregadas
  }

  /** La revisión ya resolvió los conflictos. Un solo cambio de borrador para todo el lote. */
  function sumarRecibos(confirmados: CobroConfirmado[]) {
    const { cobrado: filas, registrar: columnas } = confirmados.reduce(
      (actual, { cobrado, origen }) => sumarHaberes(actual, [cobrado], origen), draft,
    )
    // Un renglón que se agregó y quedó vacío no es un mes: no se mezcla con los que se van sumando.
    const cargadas = filas.filter(({ periodo, monto }) => periodo || monto)
    nextId.current = Math.max(nextId.current, ...cargadas.map(({ id }) => id + 1))
    edit({ cobrado: cargadas, registrar: columnas })
    const lote = confirmados[0].origen.lote
    anotar({
      destino: 'liquidacion',
      origen: lote ? 'Lote de recibos ' + lote : 'Recibo individual',
      detalle: periodosDe(confirmados.map((c) => c.cobrado)),
      versionDatos: [...new Set(confirmados.map((c) => c.origen.versionDatos))].join(', ') || undefined,
    })
  }

  function editPayment(id: number, change: Partial<PaymentInput>) {
    edit({ cobrado: draft.cobrado.map((row) => row.id === id
      ? { ...row, ...change, procedencia: origenEditado(row.procedencia) } : row) })
  }

  /** La solicitud que sale de lo cargado, y qué le falta. */
  function leer() {
    const parsed = parseLiquidation(draft)
    const regimen = leerRegimenMovil(draft.especial, serie, {
      base: draft.periodo_alta, hasta: ultimoMes, conTramos: draft.tramos_sentencia.length > 0,
    })
    const all = {
      ...(parsed.success ? {} : erroresPorCampo(parsed.error.issues)),
      ...regimen.errors,
    }
    const body = parsed.success && !regimen.errors
      ? { ...parsed.data, ...(regimen.data ? { regimen_especial: regimen.data } : {}) }
      : undefined
    return { body, all }
  }

  /** Valida los pasos hasta `upTo` (incluido) y devuelve los errores; si hay, vuelve al primer paso con alguno. */
  function check(upTo: number) {
    const { body, all } = leer()
    const pending = Object.fromEntries(Object.entries(all).filter(([field]) => liquidationStepOf(field) <= upTo))
    setErrors(pending)
    if (Object.keys(pending).length > 0) setStep(firstStepWithErrors(pending, liquidationStepOf))
    return { body, ok: Object.keys(pending).length === 0 }
  }

  function enviar(body: NonNullable<ReturnType<typeof leer>['body']>) {
    pedido.current = body
    calculation.mutate(body)
  }

  function goTo(next: number) {
    if (next > step && !check(next - 1).ok) return
    setErrors({})
    setStep(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading || calculation.isPending) return
    if (step === 0) {
      goTo(1)
      return
    }
    const { body, ok } = check(2)
    if (ok && body) enviar(body)
  }

  const mesa = useMesa({
    resultado: result, claves: [draft, serie], calculando: calculation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(errorMessage),
    recalcular: () => {
      const { body } = reading ? {} : leer()
      if (body) enviar(body)
      return Boolean(body)
    },
  })
  const ocupado = calculation.isPending && !mesa.automatico

  const registrar = draft.registrar ?? {}
  const especial = draft.especial ?? regimenMovilVacio
  const ultimoMes = ultimoMesPercibido(draft.cobrado)
  const contar = (n: number, uno: string, varios: string) => (n > 0 ? [`${n} ${n === 1 ? uno : varios}`] : [])
  const ajustes = [
    ...contar(draft.tramos_sentencia.length, 'tramo de sentencia', 'tramos de sentencia'),
    ...contar(draft.pagos_reconocidos?.length ?? 0, 'pago reconocido', 'pagos reconocidos'),
    ...contar(draft.pagos_a_cuenta?.length ?? 0, 'pago a cuenta', 'pagos a cuenta'),
    ...(draft.aporte_inssjp ? ['el descuento del aporte al INSSJP'] : []),
    ...(draft.zona_austral ? [`la residencia en ${zonasAustrales[draft.zona_austral]}`] : []),
    ...(draft.tasa && draft.tasa !== TASA_POR_DEFECTO ? [`la ${tasasInteres[draft.tasa].label.toLowerCase()}`] : []),
    ...((draft.tasa ?? TASA_POR_DEFECTO) === TASA_POR_DEFECTO && draft.adicional?.activo ? ['el adicional de la sentencia'] : []),
  ]
  const separate = separateAmounts.filter((key) => registrar[key])
  const toggleSeparate = (key: SeparateAmount, checked: boolean) => edit({ registrar: { ...registrar, [key]: checked } })
  const avisosDuplicacion = useMemo(() => advertenciasDuplicacionDescuentos(draft), [draft])
  const serieResultado = useMemo(
    () => (result ? clasificarSerieCobros(draft.cobrado, { registrar: draft.registrar, periodosResultado: result.meses }) : undefined),
    [result, draft.cobrado, draft.registrar],
  )
  const excepciones = useMemo(
    () => resumenExcepcionesLiquidacion(draft, { serieCargoCount: serie.length, versiones }),
    [draft, serie.length, versiones],
  )
  const ventanaTramos = useMemo(
    () => ({
      desde: draft.periodo_alta ? siguienteMes(draft.periodo_alta) : undefined,
      hasta: ultimoMes ?? (draft.fecha_liquidacion ? draft.fecha_liquidacion.slice(0, 7) : undefined),
    }),
    [draft.periodo_alta, ultimoMes, draft.fecha_liquidacion],
  )

  return (
    <div className="report-print report-wide grid min-w-0 gap-6">
      <PageHeader icon={FileCheck2} title="Liquidación de sentencias" vineta="monedas">
        Las diferencias e intereses de cada mes, entre lo que fijó el fallo y lo que se cobró.
      </PageHeader>

      {/* Lo que se está cambiando acá se rehace solo y lo dice el pie: un aviso arriba correría el formulario al escribir. */}
      <AvisoResultadosDesactualizados items={mesa.viejo ? desactualizados.filter(({ etapa }) => etapa !== 'liquidacion') : desactualizados} rutaActual="/liquidacion" />
      <ResumenDeDatos registros={registros} destino="liquidacion" origen={draft.origen}
        haber={draft.haber_inicial_judicial} periodo={draft.periodo_alta} liquidacion={draft} />

      {mostrarPropuesta && propuesta && (
        <PropuestaDeBase
          origen={propuesta.origen}
          tieneDatosPrevios={tieneDatos}
          resumenActual={resumenBorradorLiquidacion(draft)}
          detalleExtra={[
            propuesta.tramos_sentencia?.length
              ? `${propuesta.tramos_sentencia.length} ${propuesta.tramos_sentencia.length === 1 ? 'tramo de sentencia' : 'tramos de sentencia'}`
              : '',
            propuesta.tope_declarado_inconstitucional ? 'sin tope máximo' : '',
            propuesta.regimen_especial?.regimen ? `régimen ${regimeLabels[propuesta.regimen_especial.regimen].toLowerCase()}` : '',
          ].filter(Boolean).join(' · ')}
          notaConservacion="Los haberes percibidos y los pagos cargados se conservan."
          onAplicar={aplicarPropuesta}
          onCancelar={cancelarPropuesta}
        />
      )}

      <Mesa mesa={mesa} id="liquidacion"
        datos={[
          { rotulo: 'Haber de la sentencia', valor: formatPesos(draft.haber_inicial_judicial || '0') },
          { rotulo: 'Desde', valor: formatPeriodo(draft.periodo_alta) },
          { rotulo: 'Lo cobrado', valor: contarFilas(draft.cobrado.length, 'mes', 'meses') },
          { rotulo: 'Se liquida al', valor: formatIsoDate(draft.fecha_liquidacion) },
          ajustes.length > 0 && { rotulo: 'Con', valor: ajustes.join(', ') },
        ]}
        lectura={result && { rotulo: 'Total de la liquidación', valor: formatPesos(result.totales.neto ?? result.totales.saldo ?? result.totales.total) }}
        formulario={<form method="post" onSubmit={submit} noValidate aria-labelledby="liquidacion-parametros"
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="liquidacion-parametros" className="surface-heading m-0">Datos de la sentencia</h2>
        <FormSteps label="Pasos de la liquidación" current={step}
          labels={['Sentencia', 'Haberes percibidos', 'Ajustes (opcional)']} />
        <OrigenDeBase
          modificado={draft.origen?.modificado}
          etiquetaOrigen={draft.origen?.etiqueta}
          hayPropuestaDescartada={hayPropuestaDescartada}
          onVerPropuesta={() => setDescartada(undefined)}
        >
          {draft.origen && (
            <>
              {draft.origen.fuente === 'comparativo'
                ? 'Usamos el escenario del comparativo'
                : draft.origen.fuente === 'movilidad'
                  ? 'Usamos la movilidad calculada'
                  : `Usamos ${draft.origen.etiqueta}`}: haber de{' '}
              <strong className="tabular-amount">{formatPesos(draft.origen.haber)}</strong> con alta en{' '}
              <strong className="tabular-amount">{formatPeriodo(draft.origen.periodo)}</strong>
              {draft.origen.tramos ? ` y ${draft.origen.tramos === 1 ? 'el tramo' : `los ${draft.origen.tramos} tramos`} de la sentencia` : ''}
              {draft.origen.sinTope ? ', sin el tope del haber máximo' : ''}
              {draft.origen.regimen ? `, con la movilidad del régimen ${regimeLabels[draft.origen.regimen as keyof typeof regimeLabels].toLowerCase()}` : ''}.
              {' '}{draft.origen.conFechas ? 'Las fechas también vienen del comparativo.' : 'Completá las fechas y los haberes percibidos.'}{' '}
              {draft.origen.fuente === 'movilidad' && (
                <ShellLink to="/movilidad" state={{ anclar: draft.origen.periodo }} className="font-semibold underline">Ver ese mes en Movilidad</ShellLink>
              )}
              {draft.origen.fuente !== 'movilidad' && draft.origen.ruta && (
                <ShellLink to={draft.origen.ruta} className="font-semibold underline">Ver origen</ShellLink>
              )}
            </>
          )}
        </OrigenDeBase>
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={validation} errors={errors} title={errors.cobrado ?? errors['regimen_especial.remuneraciones_cargo'] ?? 'Revisá estos campos antes de liquidar'} />
        )}
        {step === 0 && <fieldset disabled={ocupado} className="paso-panel grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput id="liquidacion-alta" label="Período de alta" type="month" required value={draft.periodo_alta} ayuda={ayudas.periodoAlta}
            error={errors.periodo_alta} onChange={(periodo_alta) => edit({ periodo_alta })} />
          <CaseInput id="liquidacion-haber" label="Haber inicial judicial" inputMode="decimal" required ayuda={ayudas.haberJudicial}
            hint="Importe en pesos calculado según el fallo, sin separador de miles." value={draft.haber_inicial_judicial}
            error={errors.haber_inicial_judicial} onChange={(haber_inicial_judicial) => edit({ haber_inicial_judicial })} />
          <CaseInput id="liquidacion-reclamo" label="Fecha del reclamo administrativo" type="date" required ayuda={ayudas.fechaReclamo}
            value={draft.fecha_reclamo} error={errors.fecha_reclamo} onChange={(fecha_reclamo) => edit({ fecha_reclamo })} />
          <CaseInput id="liquidacion-fecha" label="Fecha de liquidación" type="date" required value={draft.fecha_liquidacion}
            hint="Último día hasta el que se calculan los intereses." error={errors.fecha_liquidacion}
            onChange={(fecha_liquidacion) => edit({ fecha_liquidacion })} />
          <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.incluir_aguinaldo} className="size-5 shrink-0 accent-accent"
              onChange={(event) => edit({ incluir_aguinaldo: event.target.checked })} />
            Incluir aguinaldo
          </label>
          <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.tope_declarado_inconstitucional && !especial.regimen} disabled={Boolean(especial.regimen)}
              className="size-5 shrink-0 accent-accent" aria-describedby={especial.regimen ? 'liquidacion-tope-ayuda' : undefined}
              onChange={(event) => edit({ tope_declarado_inconstitucional: event.target.checked })} />
            <span className="grid gap-0.5">
              El fallo declaró inconstitucional el tope del haber máximo
              {especial.regimen && (
                <span id="liquidacion-tope-ayuda" className="text-xs font-normal text-slate-600">
                  El haber máximo no recorta el haber de un régimen especial: no hay tope que sacar.
                </span>
              )}
            </span>
          </label>
          <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.minimo_garantizado ?? false} className="size-5 shrink-0 accent-accent"
              onChange={(event) => edit({ minimo_garantizado: event.target.checked })} />
            El beneficio tiene derecho al haber mínimo garantizado (Ley 24.241 art. 125)
          </label>
        </fieldset>}

        {step === 0 && (
          <RegimenMovilFields id="liquidacion-especial" value={especial} filas={serie} errors={errors}
            disabled={reading || ocupado} mesBase="el alta" base={draft.periodo_alta} hasta={ultimoMes}
            delCese={cargoDelCese(calculo)} tramos={draft.tramos_sentencia.length} onQuitarTramos={() => edit({ tramos_sentencia: [] })}
            onChange={(siguiente) => edit({ especial: siguiente })}
            onSerie={(filas) => { setSerie(filas); edit({}) }} onBusy={setReading} />
        )}

        {step === 1 && <fieldset disabled={reading || ocupado}
          className="paso-panel grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4"
        >
          <legend className="px-1 text-sm font-bold text-slate-800">Haberes percibidos</legend>
          <p className="m-0 text-sm text-slate-700">
            Informá el haber ordinario de cada mes, sin el suplemento ni los bonos. Los meses del período que querés liquidar deben ser consecutivos.
          </p>
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-1 text-sm font-semibold text-slate-900">Además del haber, en esos meses cobró</legend>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" checked={Boolean(registrar.suplemento)} className={checkbox}
                aria-describedby="liquidacion-suplemento-ayuda"
                onChange={(event) => toggleSeparate('suplemento', event.target.checked)} />
              <span className="grid gap-0.5">
                <span className="font-medium text-slate-900">El suplemento del art. 125 bis</span>
                <span id="liquidacion-suplemento-ayuda" className="text-xs text-slate-600">
                  Hasta el 82 % del SMVM. Se descuenta de la diferencia de su mes, no de la del aguinaldo.
                </span>
              </span>
            </label>
            <label className="flex min-h-11 items-start gap-3 text-sm">
              <input type="checkbox" checked={Boolean(registrar.subsidios)} className={checkbox}
                aria-describedby="liquidacion-subsidios-ayuda"
                onChange={(event) => toggleSeparate('subsidios', event.target.checked)} />
              <span className="grid gap-0.5">
                <span className="font-medium text-slate-900">Subsidios o bonos</span>
                <span id="liquidacion-subsidios-ayuda" className="text-xs text-slate-600">
                  Subsidio extraordinario, refuerzo de ingreso, ayuda económica o bono extraordinario previsional.
                </span>
              </span>
            </label>
            {registrar.subsidios && (
              <label className="ms-8 flex min-h-11 items-start gap-3 text-sm">
                <input type="checkbox" checked={Boolean(draft.fallo_abarca_subsidios)} className={checkbox}
                  aria-describedby="liquidacion-fallo-subsidios-ayuda"
                  onChange={(event) => edit({ fallo_abarca_subsidios: event.target.checked })} />
                <span className="grid gap-0.5">
                  <span className="font-medium text-slate-900">El fallo computa los subsidios y bonos como pago a cuenta</span>
                  <span id="liquidacion-fallo-subsidios-ayuda" className="text-xs text-slate-600">
                    Se descuentan de la diferencia de cada mes de los tramos de sentencia (sin tramos, de todos). Si no lo marcás, solo se informan.
                  </span>
                </span>
              </label>
            )}
          </fieldset>
          <ReciboInput existentes={draft.cobrado} periodoAlta={draft.periodo_alta || undefined} destacado={desdeRecibo}
            disabled={ocupado} onSumar={(cobrado, origen) => sumarRecibos([{ cobrado, origen }])}
            onAplicarLote={sumarRecibos} />
          <CompletarHaberes periodoAlta={draft.periodo_alta} fechaLiquidacion={draft.fecha_liquidacion}
            cobrado={draft.cobrado} conSuplemento={Boolean(registrar.suplemento)} disabled={ocupado}
            aviso={avisoDePago(especial.regimen)} onCompletar={completarHaberes} />
          <div data-guia="haberes" className="grid min-w-0 gap-3">
          <PaymentLedger
            rows={draft.cobrado}
            errors={errors}
            separate={separate}
            onEdit={editPayment}
            onRemove={(id) => edit({ cobrado: draft.cobrado.filter((row) => row.id !== id) })}
            onRemoveAll={() => edit({ cobrado: [] })}
          />
          <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
            onClick={() => addPayments([{ periodo: '', monto: '' }], 'manual')}
          >
            <Plus aria-hidden="true" size={16} /> Agregar haber percibido
          </button>
          <PlanillaInput id="liquidacion-csv" label="Elegir un archivo CSV de haberes"
            columns="Columnas: período, monto y, si los cobró aparte, suplemento y subsidios."
            example={'03/2024	168.476,58'}
            onBusy={setReading} onImport={(text) => addPayments(importPayments(text), 'planilla')} />
          </div>
          {ajustes.length > 0 && (
            <p className="m-0 text-sm text-slate-700">
              El caso tiene {enumerar(ajustes)}: se revisan en «Ajustes».
            </p>
          )}
        </fieldset>}

        {step === 2 && <div className="paso-panel grid min-w-0 gap-5">
        <ResumenExcepciones
          resumen={excepciones}
          versiones={versiones}
          onRestaurarVersion={restaurarVersion}
          avisoRestauracion={avisoRestauracion}
        />

        <CourtIntervals intervals={draft.tramos_sentencia} errors={errors} disabled={ocupado}
          description="Agregá estos tramos si el fallo indica una fórmula de movilidad distinta para algún período."
          ventana={ventanaTramos}
          onChange={(tramos_sentencia) => edit({ tramos_sentencia })} />

        {avisosDuplicacion.length > 0 && (
          <div role="status" className="callout-banner is-warning m-0 grid gap-1 text-sm">
            <strong>Revisá posibles descuentos duplicados</strong>
            <ul className="m-0 grid gap-1 ps-5">
              {avisosDuplicacion.map((aviso) => <li key={aviso}>{aviso}</li>)}
            </ul>
          </div>
        )}

        <RecognizedPayments rows={draft.pagos_reconocidos ?? []} errors={errors} disabled={ocupado}
          onChange={(pagos_reconocidos) => edit({ pagos_reconocidos })} />

        <PagosACuenta rows={draft.pagos_a_cuenta ?? []} errors={errors} disabled={ocupado}
          onChange={(pagos_a_cuenta) => edit({ pagos_a_cuenta })} />

        <AporteInssjpSelector value={draft.aporte_inssjp ?? ''} disabled={ocupado}
          onChange={(aporte_inssjp) => edit({ aporte_inssjp })} />

        <TasaInteresSelector name="liquidacion-tasa" value={draft.tasa ?? TASA_POR_DEFECTO} disabled={ocupado}
          onChange={(tasa) => edit({ tasa })}>
          Los intereses corren desde el último día de cada mes hasta la fecha de liquidación. Para una deuda previsional,
          la Corte fijó la tasa pasiva: elegí otra solo si la sentencia la ordena.
        </TasaInteresSelector>
        {(draft.tasa ?? TASA_POR_DEFECTO) === TASA_POR_DEFECTO && (
          <AdicionalTituloFields id="liquidacion-adicional" value={draft.adicional ?? adicionalVacio} errors={errors}
            disabled={ocupado} onChange={(adicional) => edit({ adicional })} />
        )}

        <ZonaAustralField id="liquidacion-zona-austral" value={draft.zona_austral ?? ''} disabled={ocupado}
          error={errors.zona_austral} onChange={(zona_austral) => edit({ zona_austral })}
          hint="Cargá lo cobrado sin la bonificación: Iusia la suma a la diferencia de cada mes y del aguinaldo (hoy, el 40 %). Iusia no verifica la residencia." />
        </div>}

        <div role="status" className={!errorMessage ? 'sr-only' : isNoData(apiError) ? 'no-data-region' : 'callout-banner is-danger'}>
          {errorMessage && isNoData(apiError) && (
            <NoDataNotice suggestion="Revisá el período de alta y las fechas del reclamo y de la liquidación.">
              <p className="m-0">{errorMessage}</p>
            </NoDataNotice>
          )}
          {errorMessage && !isNoData(apiError) && <p className="m-0 font-semibold">{mensajeLegible(errorMessage)}</p>}
          <DatosRechazados error={apiError} nombres={nombresPropios} puedeCorregir={camposPropios} onCorregir={corregir} />
          <CodigoSolicitud error={apiError} />
        </div>
        {calculation.isPending && <CalculatingState label="Calculando la liquidación" />}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {step > 0 && (
            <button type="button" className={secondaryButton + ' me-auto'} disabled={ocupado}
              onClick={() => goTo(step - 1)}>
              Atrás
            </button>
          )}
          {step === 1 && (
            <button type="button" className={secondaryButton} disabled={reading || ocupado} onClick={() => goTo(2)}>
              Ajustes opcionales
            </button>
          )}
          <button type="submit" aria-disabled={calculation.isPending || reading}
            className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60"
          >
            {step === 0 ? 'Continuar' : calculation.isPending ? 'Calculando…' : 'Calcular liquidación'} <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
      </form>}>
      {result && (
        <LiquidationResults
          result={result}
          previous={previousResult}
          serieCobros={serieResultado}
          excepciones={excepciones}
          focusResult={!calculation.isIdle && !mesa.automatico}
          abrirMes={calculation.isSuccess && mesAbierto !== locationKey ? handoff?.mes : undefined}
          onMesAbierto={marcarMesAbierto}
        />
      )}
      </Mesa>
    </div>
  )
}
