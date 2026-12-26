import { ChartNoAxesCombined } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ResumenDeDatos } from '../traspasos/ResumenDeDatos'
import { paseDeBase, useTraspasos } from '../traspasos/registro'
import { useCaseField, useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import {
  borradorMovilidadTieneDatos,
  firmaPropuestaMovilidad,
  mismoMonto,
  movilidadCoincideConPropuesta,
  propuestaMovilidadDesdeCaso,
  propuestaMovilidadDesdeHandoff,
  resumenBorradorMovilidad,
  useResultadosDesactualizados,
  type MovilidadHandoff,
  type OrigenBase,
  type PropuestaMovilidad,
} from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados, OrigenDeBase, PropuestaDeBase } from '../../components/ui/PropuestaDeBase'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { NextStep } from '../../components/ui/NextStep'
import type { MovementResult } from './movementDraft'
import type { components } from '../../api/schema'
import { handOffInterval, type CourtIntervalRow } from '../../lib/courtIntervals'
import { CaseInput, CaseSelect } from '../caso/CaseFields'
import { ayudas } from '../caso/ayudas'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { regimeLabels } from '../caso/specialRegime'
import { CourtIntervals } from './CourtIntervals'
import { MobilityResults } from './MobilityResults'
import { ResumenExcepciones } from './ResumenExcepciones'
import { resumenExcepcionesMovilidad } from './excepcionesCalculo'
import { siguienteMes } from './tramosTimeline'
import { registrarCambioSupuesto, restaurarVersionSupuesto, type VersionSupuestos } from './versionesSupuestos'
import { useSession } from '../../lib/casos/session'
import { cargoDelCese, leerRegimenMovil, regimenMovilVacio, useSerieDelCargo, type RegimenMovilDraft } from './regimenMovil'
import { RegimenMovilFields } from './RegimenMovilFields'
import { Mesa } from '../../components/ui/Mesa'
import { usePreviousResult } from '../../lib/useChangedCells'
import { useMesa } from '../../lib/useMesa'
import { compareMovement, movementSchema, type MovementComparison } from './movementDraft'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { isNoData } from '../../lib/apiErrors'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { useLocation } from 'react-router'
import { contar, formatMesLargo, formatPeriodo, formatPesos } from '../../lib/format'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type ContractError = components['schemas']['Error']
type Draft = {
  haber: string
  periodo_base: string
  periodo_hasta: string
  tramos_sentencia: CourtIntervalRow[]
  treinta_anios_efectivos: boolean
  /** Un borrador guardado antes de T-67 no lo tiene. */
  zona_austral?: string
  /** Ni uno guardado antes de T-106. */
  minimo_garantizado?: boolean
  /** Ni uno guardado antes de T-126: sin el campo, la movilidad es la general. */
  especial?: RegimenMovilDraft
  /** E1-05: procedencia de la base y período cargados. Solo para trazabilidad de pantalla; no viaja a la API. */
  origen?: OrigenBase
}

const camposPropios = ['haber', 'periodo_base', 'periodo_hasta', 'zona_austral', 'tramos_sentencia', 'regimen_especial']
const nombresPropios = { haber: 'Haber de partida', periodo_hasta: 'Período final' }

function CalculationError({ label, error, onCorregir }: { label: string; error: ContractError; onCorregir: (campo: string, problema: string) => void }) {
  return (
    <div>
      <p className="m-0 font-semibold">{label} · {mensajeLegible(error.mensaje)}</p>
      <DatosRechazados error={error} nombres={nombresPropios} puedeCorregir={camposPropios} onCorregir={onCorregir} />
      <CodigoSolicitud error={error} />
    </div>
  )
}

/** El legal puede faltar: antes de abril 1995 no hay movilidad legal cargada y solo calcula la sentencia (T-46). */
type SavedMovement = { legal?: MovementResult; judicial?: MovementResult }

function aplicarPropuestaMovilidad(current: Draft, propuesta: PropuestaMovilidad): Draft {
  const regimen = propuesta.regimen_especial ?? regimenMovilVacio
  return {
    ...current,
    haber: propuesta.haber,
    periodo_base: propuesta.periodo_base,
    treinta_anios_efectivos: propuesta.treinta_anios_efectivos ?? current.treinta_anios_efectivos,
    zona_austral: propuesta.zona_austral ?? current.zona_austral,
    especial: regimen,
    origen: { ...propuesta.origen, modificado: undefined },
  }
}

type SupuestosMovilidad = Pick<Draft, 'tramos_sentencia' | 'treinta_anios_efectivos' | 'minimo_garantizado' | 'zona_austral' | 'especial'>

const CLAVES_SUPUESTOS_MOVILIDAD: readonly (keyof SupuestosMovilidad)[] = [
  'tramos_sentencia', 'treinta_anios_efectivos', 'minimo_garantizado', 'zona_austral', 'especial',
]

function supuestosDeMovilidad(draft: Draft): SupuestosMovilidad {
  return {
    tramos_sentencia: draft.tramos_sentencia ?? [],
    treinta_anios_efectivos: draft.treinta_anios_efectivos ?? false,
    minimo_garantizado: draft.minimo_garantizado ?? false,
    zona_austral: draft.zona_austral ?? '',
    especial: draft.especial ?? regimenMovilVacio,
  }
}

const ETIQUETAS_SUPUESTOS_MOVILIDAD: Record<keyof SupuestosMovilidad, string> = {
  tramos_sentencia: 'Tramos de sentencia',
  treinta_anios_efectivos: 'Suplemento 82 % SMVM',
  minimo_garantizado: 'Haber mínimo garantizado',
  zona_austral: 'Zona austral',
  especial: 'Movilidad de régimen especial',
}

export function MovilidadPage() {
  const { state, key: locationKey } = useLocation()
  const store = useCaseStore()
  const session = useSession()
  const autor = session.sesion?.usuario.nombre ?? 'Sesión actual'
  const { registrar: anotar, registros } = useTraspasos()
  const handoff = state as MovilidadHandoff | null
  const propuestaHandoff = propuestaMovilidadDesdeHandoff(handoff)
  // Borrador y resultado viven en el caso: volver a Movilidad los encuentra como quedaron (DESIGN.md §3.2).
  const [draft, setDraft] = useCaseField<Draft>('movilidad.borrador', () => ({
    haber: '',
    periodo_base: '',
    periodo_hasta: '',
    tramos_sentencia: [],
    treinta_anios_efectivos: false,
    zona_austral: '',
    minimo_garantizado: false,
    especial: regimenMovilVacio,
  }))
  const [versiones, setVersiones] = useCaseField<VersionSupuestos<SupuestosMovilidad>[]>('movilidad.versiones', () => [])
  const [avisoRestauracion, setAvisoRestauracion] = useState('')
  const rondaNueva = useRef(true)
  const [serie, setSerie] = useSerieDelCargo()
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [saved, setSaved] = useCaseField<SavedMovement | undefined>('movilidad.resultado', undefined)
  // La solicitud va con el resultado: el caso guardado conserva las dos, tal como se enviaron y llegaron.
  const [, setSolicitud] = useCaseField<MovementComparison | undefined>('movilidad.solicitud', undefined)
  const markStage = useMarkStage()
  const appliedHandoff = useRef<string | null>(null)
  const [descartada, setDescartada] = useState<string>()
  const desactualizados = useResultadosDesactualizados().filter((item) => item.etapa === 'movilidad' || item.etapa === 'liquidacion')

  const propuestaCaso = propuestaMovilidadDesdeCaso(store)
  const propuesta = propuestaHandoff ?? propuestaCaso
  const firmaPropuesta = propuesta ? firmaPropuestaMovilidad(propuesta) : undefined
  const tieneDatos = borradorMovilidadTieneDatos(draft)
  const coincide = propuesta ? movilidadCoincideConPropuesta(draft, propuesta) : true
  const mostrarPropuesta = Boolean(propuesta && !coincide && descartada !== firmaPropuesta)
  const hayPropuestaDescartada = Boolean(propuesta && !coincide && descartada === firmaPropuesta)

  // Un traspaso nuevo (desde el haber, el retiro o la pensión) se aplica directo solo si Movilidad está vacía.
  // Si ya hay datos cargados, no sobrescribe en silencio: muestra la tarjeta PropuestaDeBase.
  useEffect(() => {
    if (!propuestaHandoff || appliedHandoff.current === locationKey) return
    appliedHandoff.current = locationKey
    setDescartada(undefined)
    if (tieneDatos) return
    setDraft((current) => aplicarPropuestaMovilidad(current, propuestaHandoff))
    anotar(paseDeBase(propuestaHandoff))
  }, [propuestaHandoff, locationKey, setDraft, tieneDatos, anotar])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLDivElement>(null)
  const pedido = useRef<MovementComparison>(undefined)
  const calculation = useMutation({
    mutationFn: compareMovement,
    gcTime: 0,
    onSuccess: ({ legal, judicial }, body) => {
      const shown = legal.data ?? judicial?.data
      // Si mientras tanto se cambió un dato, esto ya no es lo que se pidió.
      if (!shown || pedido.current !== body) return
      setSaved({ legal: legal.data, judicial: judicial?.data })
      setSolicitud(body)
      rondaNueva.current = true
      markStage('movilidad', '/movilidad', shown.version_datos)
    },
  })
  const legalError = calculation.data?.legal.error
  const courtError = calculation.data?.judicial?.error
  const legal = calculation.data?.legal.data ?? (calculation.isIdle ? saved?.legal : undefined)
  const judicial = calculation.data?.judicial?.data ?? (calculation.isIdle ? saved?.judicial : undefined)
  const scenarios = useMemo(() => (legal || judicial ? { legal, judicial } : undefined), [legal, judicial])
  const base = legal ?? judicial
  const previousScenarios = usePreviousResult(scenarios)
  const especial = draft.especial ?? regimenMovilVacio
  const errorLegal = especial.regimen ? 'Con la movilidad general' : 'Criterio legal'
  const errorJudicial = especial.regimen ? 'Con la movilidad del régimen' : 'Con tramos de sentencia'
  const excepciones = useMemo(
    () => resumenExcepcionesMovilidad(draft, { serieCargoCount: serie.length, versiones }),
    [draft, serie.length, versiones],
  )
  const ventanaTramos = useMemo(
    () => ({
      desde: draft.periodo_base ? siguienteMes(draft.periodo_base) : undefined,
      hasta: draft.periodo_hasta || undefined,
    }),
    [draft.periodo_base, draft.periodo_hasta],
  )

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    const claveSupuesto = CLAVES_SUPUESTOS_MOVILIDAD.find((clave) => clave in change)
    if (claveSupuesto) {
      const anterior = supuestosDeMovilidad(draft)
      const actual = supuestosDeMovilidad({ ...draft, ...change })
      const siguientes = registrarCambioSupuesto(versiones, {
        clave: claveSupuesto,
        resumenCambio: `Antes de cambiar «${ETIQUETAS_SUPUESTOS_MOVILIDAD[claveSupuesto]}»`,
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
      if (previous.origen && ('haber' in change || 'periodo_base' in change)) {
        const modificado = !mismoMonto(next.haber, previous.origen.haber) || next.periodo_base !== previous.origen.periodo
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
    const restaurada = restaurarVersionSupuesto(versiones, id, { actual: supuestosDeMovilidad(draft), autor })
    if (!restaurada) return
    setVersiones(restaurada.historial)
    setDraft((previous) => ({ ...previous, ...restaurada.datos }))
    setAvisoRestauracion('Se restauró la versión previa de los supuestos. El haber de partida y los períodos se conservaron.')
    rondaNueva.current = true
    setErrors({})
    pedido.current = undefined
    calculation.reset()
    setSaved(undefined)
  }

  function aplicarPropuesta() {
    if (!propuesta) return
    setDraft((current) => aplicarPropuestaMovilidad(current, propuesta))
    anotar(paseDeBase(propuesta))
    setErrors({})
    setDescartada(undefined)
    pedido.current = undefined
    calculation.reset()
    setSaved(undefined)
  }

  function cancelarPropuesta() {
    if (firmaPropuesta) setDescartada(firmaPropuesta)
  }

  const corregir = (campo: string, problema: string) => setErrors({ [campo]: problema })

  /** La solicitud que sale de lo cargado, o qué le falta. */
  function leer(): { body: MovementComparison; errores?: undefined } | { errores: Record<string, string> } {
    const parsed = movementSchema.safeParse(draft)
    const regimen = leerRegimenMovil(draft.especial, serie, {
      base: draft.periodo_base, hasta: draft.periodo_hasta, conTramos: draft.tramos_sentencia.length > 0,
    })
    if (parsed.success && !regimen.errors) return { body: { ...parsed.data, ...(regimen.data ? { regimen_especial: regimen.data } : {}) } }
    return { errores: { ...(parsed.success ? {} : erroresPorCampo(parsed.error.issues)), ...regimen.errors } }
  }

  function enviar(body: MovementComparison) {
    pedido.current = body
    calculation.mutate(body)
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending) return
    const leido = leer()
    if (leido.errores) setErrors(leido.errores)
    else enviar(leido.body)
  }

  const mesa = useMesa({
    resultado: base, claves: [draft, serie], calculando: calculation.isPending,
    conErrores: Object.keys(errors).length > 0 || Boolean(legalError || courtError),
    recalcular: () => {
      const leido = leer()
      if (!leido.errores) enviar(leido.body)
      return !leido.errores
    },
  })
  const ocupado = calculation.isPending && !mesa.automatico
  const ultimo = (judicial ?? legal)?.haber_final

  return (
    <div className="report-print grid min-w-0 gap-6">
      <PageHeader icon={ChartNoAxesCombined} title="Movilidad" vineta="reloj">
        Un haber mes por mes, por ley o como manda una sentencia.
      </PageHeader>

      {/* Lo que se está cambiando acá se rehace solo y lo dice el pie: un aviso arriba correría el formulario al escribir. */}
      <AvisoResultadosDesactualizados items={mesa.viejo ? desactualizados.filter(({ etapa }) => etapa !== 'movilidad') : desactualizados} rutaActual="/movilidad" />
      <ResumenDeDatos registros={registros} destino="movilidad" origen={draft.origen}
        haber={draft.haber} periodo={draft.periodo_base} />

      {mostrarPropuesta && propuesta && (
        <PropuestaDeBase
          origen={propuesta.origen}
          tieneDatosPrevios={tieneDatos}
          resumenActual={resumenBorradorMovilidad(draft)}
          detalleExtra={[
            propuesta.treinta_anios_efectivos ? '30 años de aportes efectivos' : '',
            propuesta.zona_austral ? `zona ${zonasAustrales[propuesta.zona_austral as ZonaAustral]}` : '',
            propuesta.regimen_especial?.regimen ? `régimen ${regimeLabels[propuesta.regimen_especial.regimen].toLowerCase()}` : '',
          ].filter(Boolean).join(' · ')}
          onAplicar={aplicarPropuesta}
          onCancelar={cancelarPropuesta}
        />
      )}

      <Mesa mesa={mesa} id="movilidad"
        datos={[
          { rotulo: 'Haber de partida', valor: formatPesos(draft.haber || '0') },
          { rotulo: 'Período', valor: `${formatPeriodo(draft.periodo_base)} a ${formatPeriodo(draft.periodo_hasta)}` },
          draft.tramos_sentencia.length > 0 && { rotulo: 'Sentencia', valor: contar(draft.tramos_sentencia.length, 'tramo', 'tramos') },
          especial.regimen ? { rotulo: 'Régimen', valor: regimeLabels[especial.regimen] } : undefined,
          draft.treinta_anios_efectivos && { rotulo: 'Aportes efectivos', valor: '30 años o más' },
          draft.minimo_garantizado ? { rotulo: 'Haber mínimo', valor: 'Garantizado' } : undefined,
          draft.zona_austral ? { rotulo: 'Zona austral', valor: zonasAustrales[draft.zona_austral as ZonaAustral] } : undefined,
        ]}
        lectura={base && ultimo ? { rotulo: `Haber de ${formatMesLargo(base.periodo_final)}${judicial && legal ? `, ${errorJudicial.toLowerCase()}` : ''}`, valor: formatPesos(ultimo) } : undefined}
        formulario={<form method="post" onSubmit={calculate} noValidate aria-labelledby="movilidad-parametros"
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="movilidad-parametros" className="surface-heading m-0">Haber y período de análisis</h2>
        <OrigenDeBase
          modificado={draft.origen?.modificado}
          etiquetaOrigen={draft.origen?.etiqueta}
          hayPropuestaDescartada={hayPropuestaDescartada}
          onVerPropuesta={() => setDescartada(undefined)}
        >
          {draft.origen && (
            <>
              Cargamos el {draft.origen.etiqueta} de <strong className="tabular-amount">{formatPesos(draft.origen.haber)}</strong> con alta en{' '}
              <strong className="tabular-amount">{formatPeriodo(draft.origen.periodo)}</strong>
              {draft.origen.treintaAnios && ', con 30 años de aportes efectivos'}
              {draft.origen.zonaAustral && `, con residencia en ${zonasAustrales[draft.origen.zonaAustral as ZonaAustral]}`}
              {draft.origen.regimen && `, del régimen ${regimeLabels[draft.origen.regimen as keyof typeof regimeLabels].toLowerCase()}`}. Elegí hasta qué período proyectarlo
              {draft.origen.regimen && ' y cargá la remuneración del cargo de cada mes en que cambió'}.
            </>
          )}
        </OrigenDeBase>
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={validation} errors={errors}
            title={errors['regimen_especial.remuneraciones_cargo'] ?? 'Revisá estos campos antes de calcular'} />
        )}
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4 sm:grid-cols-3">
          <CaseInput id="movilidad-haber" label="Haber de partida" inputMode="decimal" required value={draft.haber} ayuda={ayudas.haberMovilidad}
            hint="Importe en pesos, sin separador de miles." error={errors.haber} onChange={(haber) => edit({ haber })} />
          <CaseInput id="movilidad-base" label="Período base" type="month" required value={draft.periodo_base} ayuda={ayudas.periodoBase}
            hint="Mes al que pertenece el haber." error={errors.periodo_base}
            onChange={(periodo_base) => edit({ periodo_base })} />
          <CaseInput id="movilidad-hasta" label="Período final" type="month" required value={draft.periodo_hasta}
            error={errors.periodo_hasta} onChange={(periodo_hasta) => edit({ periodo_hasta })} />
        </fieldset>

        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={draft.treinta_anios_efectivos} disabled={ocupado}
            aria-describedby="movilidad-efectivos-ayuda"
            className="mt-0.5 size-5 shrink-0 accent-accent"
            onChange={(event) => edit({ treinta_anios_efectivos: event.target.checked })} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">Acredita 30 años o más de aportes efectivos</span>
            <span id="movilidad-efectivos-ayuda" className="text-xs text-slate-600">
              Sin servicios por moratoria. Informa cada mes el suplemento hasta el 82 % del SMVM (Ley 24.241 art. 125 bis).
            </span>
          </span>
        </label>

        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={draft.minimo_garantizado ?? false} disabled={ocupado}
            aria-describedby="movilidad-minimo-ayuda"
            className="mt-0.5 size-5 shrink-0 accent-accent"
            onChange={(event) => edit({ minimo_garantizado: event.target.checked })} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">Tiene derecho al haber mínimo garantizado</span>
            <span id="movilidad-minimo-ayuda" className="text-xs text-slate-600">
              Cada mes compara el haber con el mínimo del mes y muestra el que se paga (Ley 24.241 art. 125). La movilidad sigue sobre el haber.
            </span>
          </span>
        </label>

        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseSelect<ZonaAustral | ''> id="movilidad-zona-austral" label="Zona austral" options={zonasAustrales}
            emptyLabel="No reside en la zona austral" error={errors.zona_austral}
            hint="Informa cada mes la bonificación de la Ley 19.485, con el coeficiente de ese mes."
            value={draft.zona_austral ?? ''} onChange={(zona_austral) => edit({ zona_austral })} />
        </div>

        <RegimenMovilFields id="movilidad-especial" value={especial} filas={serie} errors={errors} disabled={ocupado}
          mesBase="el período base" base={draft.periodo_base} hasta={draft.periodo_hasta} delCese={cargoDelCese(calculo)}
          tramos={draft.tramos_sentencia.length} onQuitarTramos={() => edit({ tramos_sentencia: [] })}
          onChange={(siguiente) => edit({ especial: siguiente })}
          onSerie={(filas) => { setSerie(filas); edit({}) }} />

        <CourtIntervals intervals={draft.tramos_sentencia} errors={errors} disabled={ocupado}
          description="Si tenés una sentencia, agregá los períodos y fórmulas que indica para compararlos con el criterio legal."
          ventana={ventanaTramos}
          onChange={(tramos_sentencia) => edit({ tramos_sentencia })} />

        <ResumenExcepciones
          resumen={excepciones}
          versiones={versiones}
          onRestaurarVersion={restaurarVersion}
          avisoRestauracion={avisoRestauracion}
        />

        <div role="status" className={!(legalError || courtError) ? 'sr-only' : isNoData(legalError, courtError) ? 'no-data-region' : 'callout-banner is-danger'}>
          {isNoData(legalError, courtError) ? (
            <NoDataNotice suggestion="Revisá el período base y el final, o los tramos y fórmulas de la sentencia.">
              {legalError && <CalculationError label={errorLegal} error={legalError} onCorregir={corregir} />}
              {courtError && <CalculationError label={errorJudicial} error={courtError} onCorregir={corregir} />}
            </NoDataNotice>
          ) : (
            <>
              {legalError && <CalculationError label={errorLegal} error={legalError} onCorregir={corregir} />}
              {courtError && <CalculationError label={errorJudicial} error={courtError} onCorregir={corregir} />}
            </>
          )}
        </div>
        {calculation.isPending && <CalculatingState label="Calculando la movilidad" />}
        <button type="submit" aria-disabled={ocupado}
          className="inline-flex min-h-12 items-center gap-2 justify-self-end rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60"
        >
          {calculation.isPending ? 'Calculando…' : 'Calcular movilidad'} <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>}>
      {base && (
        <MobilityResults legal={legal} judicial={judicial} focusResult={!courtError && !calculation.isIdle && !mesa.automatico} previous={previousScenarios}
          excepciones={excepciones}
          anchorPeriod={handoff?.anclar}
          next={(
            <NextStep to="/liquidacion" label="Liquidar la sentencia"
              state={{
                versionDatos: base.version_datos,
                haber_inicial_judicial: base.haber_base,
                periodo_alta: base.periodo_base,
                periodo_hasta: base.periodo_final,
                tramos_sentencia: draft.tramos_sentencia.map(handOffInterval),
                zona_austral: draft.zona_austral || undefined,
                minimo_garantizado: draft.minimo_garantizado || undefined,
                regimen_especial: especial.regimen ? especial : undefined,
              }}
              hint={especial.regimen
                ? 'Siguiente paso: liquidar las diferencias con este haber y la movilidad del régimen.'
                : 'Siguiente paso: liquidar las diferencias con este haber y los tramos de la sentencia.'} />
          )} />
      )}
      </Mesa>
    </div>
  )
}
