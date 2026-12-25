import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { useMutation } from '@tanstack/react-query'
import { Scale } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { apiClient, apiEnv } from '../../api/client'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { PageHeader } from '../../components/ui/PageHeader'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { isNoData } from '../../lib/apiErrors'
import { useResultadosDesactualizados } from '../../lib/caso/estadoBase'
import { useCaseField, useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import type { OtraPantalla } from '../../lib/corregir'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { esDeLaCarga } from '../caso/camposDeLaCarga'
import { datoPorRecuperar, solicitudRevisable } from '../../lib/caso/solicitudRevisable'
import { CaseInput, PlanillaInput } from '../caso/CaseFields'
import { regimeLabels } from '../caso/specialRegime'
import { ayudas } from '../caso/ayudas'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import {
  importPayments, liquidacionVacia, sumarHaberes, ultimoMesPercibido, type LiquidationDraft, type LiquidationResult,
} from '../liquidacion/liquidationDraft'
import { clasificarSerieCobros } from '../liquidacion/serieCobros'
import { avisoDePago, cargoDelCese, leerSerie, mesBaseSinRegla, useSerieDelCargo } from '../movilidad/regimenMovil'
import { SerieDelCargo } from '../movilidad/RegimenMovilFields'
import { ResumenExcepciones } from '../movilidad/ResumenExcepciones'
import { resumenExcepcionesComparativo } from '../movilidad/excepcionesCalculo'
import { siguienteMes } from '../movilidad/tramosTimeline'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { conVigencia } from '../exportacion/expediente'
import { comparisonReport } from '../exportacion/reportData'
import { registrarCambioSupuesto, restaurarVersionSupuesto, type VersionSupuestos } from '../movilidad/versionesSupuestos'
import { useSession } from '../../lib/casos/session'
import { ComparativoResults } from './ComparativoResults'
import { EscenariosEditor } from './EscenariosEditor'
import {
  armarSolicitud, borradorConLiquidacion, borradorVacio, crearBaseReferencia, ejemploDelComparativo, escenariosDesdeResultado,
  escenariosDesactualizados, escenariosIniciales, estadoBaseEstimada, motivoSinPropuestaVigente, regimenDelCaso,
  serieCargoDesactualizada, siguienteIdEscenario, tienePropuestaAutomaticaVigente, validarBorrador,
  type BaseReferencia, type ComparativoBorrador, type ComparativoResultado, type ComparativoSolicitud,
  type EscenarioBorrador, type HaberInicialSolicitud,
} from './comparativoDraft'

import { ResumenDeDatos } from '../traspasos/ResumenDeDatos'
import { revisarCobros } from '../traspasos/datos'
import { periodosDe, useTraspasos } from '../traspasos/registro'

/** Lo cobrado se carga en Liquidación y el caso, en la carga: un rechazo de esos datos lleva ahí. */
function dondeSeCorrige(campo: string): OtraPantalla | undefined {
  if (/^cobrado(\.|$)/.test(campo)) return { to: '/liquidacion', campo, lugar: 'en Liquidación' }
  const delCaso = /^haber_inicial\.(.+)/.exec(campo)?.[1]
  return delCaso && esDeLaCarga(delCaso) ? { to: '/caso', campo: delCaso, lugar: 'en la carga' } : undefined
}

type SupuestosComparativo = Pick<
  ComparativoBorrador,
  'modoEscenarios' | 'escenarios' | 'base_referencia' | 'base_inicial' | 'cobrado'
>

const CLAVES_SUPUESTOS_COMPARATIVO: readonly (keyof SupuestosComparativo)[] = [
  'modoEscenarios', 'escenarios', 'base_referencia', 'base_inicial', 'cobrado',
]

const ETIQUETAS_SUPUESTOS_COMPARATIVO: Record<keyof SupuestosComparativo, string> = {
  modoEscenarios: 'Modo de escenarios',
  escenarios: 'Escenarios personalizados',
  base_referencia: 'Base estimada',
  base_inicial: 'Base inicial',
  cobrado: 'Origen de lo cobrado',
}

function supuestosDeComparativo(borrador: ComparativoBorrador): SupuestosComparativo {
  return {
    modoEscenarios: borrador.modoEscenarios ?? 'automatico',
    escenarios: borrador.escenarios,
    base_referencia: borrador.base_referencia,
    base_inicial: borrador.base_inicial,
    cobrado: borrador.cobrado,
  }
}

/** Lo que se sigue mientras se cambian los datos: el retroactivo del escenario que más paga. */
function lecturaDelMayor(resultado: ComparativoResultado) {
  const mayor = resultado.escenarios.find(({ nombre }) => nombre === resultado.mayor_total)
  return mayor?.totales ? { rotulo: mayor.nombre, valor: formatPesos(mayor.totales.total) } : { rotulo: 'Retroactivo', valor: 'Ninguno' }
}

/** Comparativo de escenarios (contrato T-70): qué paga cada criterio y cada fallo para el caso cargado. */
export function ComparativoPage() {
  const session = useSession()
  const autor = session.sesion?.usuario.nombre ?? 'Sesión actual'
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [solicitudCarga] = useCaseField<HaberInicialSolicitud | undefined>('carga.solicitud', undefined)
  const [liquidacion, setLiquidacion] = useCaseField<LiquidationDraft | undefined>('liquidacion.borrador', undefined)
  const [, setLiquidado] = useCaseField<LiquidationResult | undefined>('liquidacion.resultado', undefined)
  const [serie, setSerie] = useSerieDelCargo()
  const [elegido, setBorrador] = useCaseField<ComparativoBorrador>('comparativo.borrador', borradorVacio)
  const [versiones, setVersiones] = useCaseField<VersionSupuestos<SupuestosComparativo>[]>('comparativo.versiones', () => [])
  const [avisoRestauracion, setAvisoRestauracion] = useState('')
  const [guardado, setGuardado] = useCaseField<ComparativoResultado | undefined>('comparativo.resultado', undefined)
  const [solicitudGuardada, setSolicitud] = useCaseField<ComparativoSolicitud | undefined>('comparativo.solicitud', undefined)
  const markStage = useMarkStage()
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [descarteAutomatico, setDescarteAutomatico] = useState<{
    escenarios: EscenarioBorrador[]
    base_referencia?: BaseReferencia
    base_inicial?: string
    siguiente_id?: number
  } | null>(null)

  // El caso tal como se calculó el haber; si todavía no se calculó, la solicitud que armó la carga.
  const casoCalculado = solicitudRevisable(calculo?.request)
  const caso = casoCalculado ?? solicitudRevisable(solicitudCarga)
  const store = useCaseStore()
  const incompleto = Boolean(calculo?.result || solicitudCarga)
  const faltante = !caso && incompleto ? datoPorRecuperar(store, solicitudCarga ?? calculo?.request) : undefined
  const desactualizado = useResultadosDesactualizados().find(item => item.etapa === 'comparacion')
  const { registros, registrar } = useTraspasos()
  const fuente = casoCalculado ? 'Haber inicial' : 'Carga del caso'
  const version = casoCalculado ? calculo?.result?.version_datos : undefined
  const haberes = useMemo(() => revisarCobros(liquidacion, true), [liquidacion])
  const serieLiquidacion = useMemo(
    () => clasificarSerieCobros(liquidacion?.cobrado ?? [], { soloHaber: true }),
    [liquidacion],
  )
  const borrador = borradorConLiquidacion(elegido, liquidacion, haberes)
  const modoEscenarios = borrador.modoEscenarios ?? 'automatico'
  const escenariosEditables = borrador.escenarios ?? []
  const estadoBase = estadoBaseEstimada(borrador)
  const { regimen, simultaneidad, prorrata } = regimenDelCaso(caso, calculo?.result)
  const escenariosCambiaron = Boolean(guardado) && escenariosDesactualizados(borrador, solicitudGuardada)
  const serieCambiada = Boolean(guardado && regimen) && serieCargoDesactualizada(serie, solicitudGuardada)
  const motivoDesactualizado = desactualizado?.motivo
    ?? (escenariosCambiaron
      ? 'Cambiaron los escenarios de la comparación.'
      : serieCambiada
        ? 'Cambió la remuneración del cargo.'
        : undefined)
  const pago = avisoDePago(caso?.regimen)
  // El último mes que se compara: el de lo cobrado o el de la liquidación. Sin ninguno de los dos, lo fija la API.
  const hasta = borrador.cobrado === 'liquidacion' && haberes.validos.length > 0
    ? ultimoMesPercibido(haberes.validos)
    : borrador.fecha_liquidacion.slice(0, 7) || undefined

  const comparacion = useMutation({
    mutationFn: ({ body }: { body: ComparativoSolicitud; fuente: string }) => apiClient.POST('/v1/comparativo', {
      body,
      ...(apiEnv.mode === 'mock' && ejemploDelComparativo(body) ? { headers: { Prefer: `example=${ejemploDelComparativo(body)}` } } : {}),
    }),
    gcTime: 0,
    onSuccess: ({ data }, { body, fuente }) => {
      if (!data) return
      registrar({
        destino: 'comparativo', origen: body.cobrado ? fuente + ' y Liquidación' : fuente,
        detalle: [
          'Alta ' + formatPeriodo(body.haber_inicial.periodo_alta),
          body.cobrado
            ? periodosDe(body.cobrado)
            : body.escenarios?.length
              ? `Cobros estimados con «${body.escenarios[0].nombre}»`
              : 'Cobros estimados por Iusia',
          body.escenarios?.length
            ? `${body.escenarios.length} ${body.escenarios.length === 1 ? 'escenario' : 'escenarios'} (base: ${body.escenarios[0].nombre})`
            : undefined,
          body.fecha_reclamo && 'Reclamo ' + formatIsoDate(body.fecha_reclamo),
          body.fecha_liquidacion && 'Liquidación ' + formatIsoDate(body.fecha_liquidacion),
          body.remuneraciones_cargo && 'Serie del cargo',
        ].filter(Boolean).join(' · '),
        versionDatos: data.version_datos,
      })
      setGuardado(data)
      setSolicitud(body)
      setDescarteAutomatico(null)
      markStage('comparacion', '/comparativo', data.version_datos)
    },
  })
  const errorApi = comparacion.data?.error
  const resultado = comparacion.data?.data ?? (comparacion.isIdle ? guardado : undefined)
  const serieComparada = useMemo(() => {
    if (resultado?.cobrado !== 'informado' || !liquidacion?.cobrado.length) return undefined
    if (solicitudGuardada?.cobrado?.length) {
      return clasificarSerieCobros(liquidacion.cobrado, {
        soloHaber: true,
        periodosResultado: solicitudGuardada.cobrado.map(({ periodo, monto }) => ({
          periodo,
          haber_cobrado: monto,
        })),
      })
    }
    return serieLiquidacion
  }, [resultado, liquidacion, solicitudGuardada, serieLiquidacion])
  const propuestaAutomaticaVigente = tienePropuestaAutomaticaVigente({
    resultado,
    solicitudGuardada,
    desactualizado: Boolean(motivoDesactualizado),
  })
  const motivoSinPropuesta = motivoSinPropuestaVigente({
    resultado,
    solicitudGuardada,
    desactualizado: Boolean(motivoDesactualizado),
  })

  function editar(cambio: Partial<ComparativoBorrador>) {
    const claveSupuesto = CLAVES_SUPUESTOS_COMPARATIVO.find((clave) => clave in cambio)
    if (claveSupuesto) {
      const siguiente = { ...borrador, ...cambio }
      const historial = registrarCambioSupuesto(versiones, {
        clave: claveSupuesto,
        resumenCambio: `Antes de cambiar «${ETIQUETAS_SUPUESTOS_COMPARATIVO[claveSupuesto]}»`,
        anterior: supuestosDeComparativo(borrador),
        actual: supuestosDeComparativo(siguiente),
        autor,
      })
      if (historial !== versiones) {
        setVersiones(historial)
        setAvisoRestauracion('')
      }
    }
    setBorrador({ ...borrador, ...cambio, propio: true })
    setErrores({})
  }

  function restaurarVersion(id: number) {
    const restaurada = restaurarVersionSupuesto(versiones, id, {
      actual: supuestosDeComparativo(borrador),
      autor,
    })
    if (!restaurada) return
    const ultimoId = Math.max(
      borrador.siguiente_id ?? 0,
      borrador.base_referencia?.id ?? 0,
      restaurada.datos.base_referencia?.id ?? 0,
      ...(borrador.escenarios ?? []).map((item) => item.id),
      ...(restaurada.datos.escenarios ?? []).map((item) => item.id),
    )
    setVersiones(restaurada.historial)
    setBorrador({
      ...borrador,
      modoEscenarios: restaurada.datos.modoEscenarios ?? 'automatico',
      escenarios: restaurada.datos.escenarios,
      base_referencia: restaurada.datos.base_referencia,
      base_inicial: restaurada.datos.base_inicial,
      cobrado: restaurada.datos.cobrado,
      siguiente_id: ultimoId,
      propio: true,
    })
    setAvisoRestauracion('Se restauró la versión previa de los supuestos. Las fechas del cálculo se conservaron.')
    setErrores({})
  }

  const excepcionesComparativo = useMemo(
    () => resumenExcepcionesComparativo(borrador, {
      serieCargoCount: serie.length,
      haberesCount: haberes.validos.length,
      versiones,
    }),
    [borrador, serie.length, haberes.validos.length, versiones],
  )
  const ventanaTramos = useMemo(
    () => ({
      desde: caso?.periodo_alta ? siguienteMes(caso.periodo_alta) : undefined,
      hasta,
    }),
    [caso?.periodo_alta, hasta],
  )

  /** Los datos pueden estar plegados: se va al editor cuando ya se abrieron. */
  function enfocarEditor() {
    requestAnimationFrame(() => requestAnimationFrame(() =>
      document.getElementById('comparativo-editor-escenarios')?.scrollIntoView?.({ block: 'start' })))
  }

  function personalizarDesdePropuesta() {
    if (!resultado || !propuestaAutomaticaVigente) return
    const idInicial = siguienteIdEscenario(escenariosEditables, borrador.siguiente_id, borrador.base_referencia?.id)
    const lista = escenariosDesdeResultado(resultado, idInicial)
    const inicial = lista.length > 0 ? lista : escenariosIniciales(idInicial)
    const baseRef = crearBaseReferencia(inicial[0])
    setDescarteAutomatico(null)
    editar({
      modoEscenarios: 'personalizado',
      escenarios: inicial,
      base_referencia: baseRef,
      base_inicial: baseRef.nombre,
      siguiente_id: Math.max(borrador.siguiente_id ?? 0, ...inicial.map((item) => item.id)),
    })
    enfocarEditor()
  }

  function personalizarNuevo() {
    const idInicial = siguienteIdEscenario(escenariosEditables, borrador.siguiente_id, borrador.base_referencia?.id)
    const lista = escenariosIniciales(idInicial)
    const baseRef = crearBaseReferencia(lista[0])
    setDescarteAutomatico(null)
    editar({
      modoEscenarios: 'personalizado',
      escenarios: lista,
      base_referencia: baseRef,
      base_inicial: baseRef.nombre,
      siguiente_id: Math.max(borrador.siguiente_id ?? 0, ...lista.map((item) => item.id)),
    })
  }

  function volverAutomatico() {
    const ultimoId = Math.max(
      borrador.siguiente_id ?? 0,
      borrador.base_referencia?.id ?? 0,
      ...escenariosEditables.map((item) => item.id),
    )
    if (escenariosEditables.length > 0) {
      setDescarteAutomatico({
        escenarios: escenariosEditables,
        base_referencia: borrador.base_referencia,
        base_inicial: borrador.base_inicial,
        siguiente_id: ultimoId,
      })
    }
    editar({
      modoEscenarios: 'automatico',
      escenarios: undefined,
      base_referencia: undefined,
      base_inicial: undefined,
      siguiente_id: ultimoId,
    })
  }

  function recuperarDescarteAutomatico() {
    if (!descarteAutomatico) return
    const ultimoId = Math.max(
      borrador.siguiente_id ?? 0,
      descarteAutomatico.siguiente_id ?? 0,
      descarteAutomatico.base_referencia?.id ?? 0,
      ...descarteAutomatico.escenarios.map((item) => item.id),
    )
    setDescarteAutomatico(null)
    editar({
      modoEscenarios: 'personalizado',
      escenarios: descarteAutomatico.escenarios,
      base_referencia: descarteAutomatico.base_referencia,
      base_inicial: descarteAutomatico.base_inicial,
      siguiente_id: ultimoId,
    })
  }

  function actualizarEscenarios(escenarios: EscenarioBorrador[], siguienteId?: number) {
    const ultimoId = Math.max(
      borrador.siguiente_id ?? 0,
      siguienteId ?? 0,
      borrador.base_referencia?.id ?? 0,
      ...escenarios.map((item) => item.id),
    )
    editar({ modoEscenarios: 'personalizado', escenarios, siguiente_id: ultimoId })
  }

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!caso) return
    // La serie del cargo es opcional: sin ella, la API compara los demás escenarios.
    const conSerie = regimen && serie.length > 0
    const siguientes = validarBorrador(borrador, {
      permiteRegimenEspecial: Boolean(regimen),
      tieneSerieCargo: Boolean(conSerie),
    })
    if (borrador.cobrado === 'liquidacion' && !haberes.validos.length && !haberes.invalidos) {
      siguientes.cobrado = 'No hay haberes cargados en Liquidación. Cargalos o elegí estimar lo cobrado.'
    }
    if (borrador.cobrado === 'liquidacion' && haberes.invalidos > 0) {
      siguientes.cobrado = `Hay ${haberes.invalidos} ${haberes.invalidos === 1 ? 'haber incompleto' : 'haberes incompletos'} en Liquidación. Corregilos o estimá lo cobrado.`
    }
    const cargo = conSerie ? leerSerie(serie, { base: caso.periodo_alta, hasta }) : undefined
    const sinRegla = conSerie ? mesBaseSinRegla(regimen, caso.periodo_alta) : undefined
    if (sinRegla) siguientes.remuneraciones_cargo = sinRegla
    Object.assign(siguientes, cargo?.errors)
    setErrores(siguientes)
    if (Object.keys(siguientes).length) return
    // Con lo que se comparó queda fijo: si Liquidación cambia después, se avisa que la comparación quedó vieja.
    setBorrador({ ...borrador, propio: true })
    comparacion.mutate({
      body: armarSolicitud(caso, borrador, haberes.validos, cargo?.data),
      fuente: version ? fuente + ' (datos ' + version + ')' : fuente,
    })
  }

  // Cada comparación queda en el registro del caso: acá se vuelve a comparar a mano.
  const mesa = useMesa({
    resultado, claves: [elegido, serie, borrador.cobrado === 'liquidacion' ? liquidacion?.cobrado : undefined], calculando: comparacion.isPending,
    // Al volver a un caso con la comparación vieja, los datos se ven abiertos: hay que comparar otra vez.
    conErrores: Object.keys(errores).length > 0 || Boolean(errorApi || motivoDesactualizado) || comparacion.isError,
  })

  const igualQueEnLiquidacion = (campo: 'fecha_reclamo' | 'fecha_liquidacion') =>
    Boolean(borrador[campo]) && borrador[campo] === liquidacion?.[campo]

  /** Lo que cobró va a Liquidación, que es donde vive: el comparativo lo usa desde ahí. */
  function sumarCobrado(text: string) {
    const pagos = importPayments(text)
    setLiquidacion(sumarHaberes(liquidacion ?? liquidacionVacia, pagos, { version: 1, fuente: 'planilla' }))
    setLiquidado(undefined)
    if (pagos.length) registrar({ destino: 'liquidacion', origen: 'Planilla de Comparar escenarios', detalle: periodosDe(pagos) })
    editar({ cobrado: 'liquidacion' })
    return pagos.length
  }

  return (
    <div className="grid min-w-0 gap-6 pt-4 sm:pt-0">
      <PageHeader icon={Scale} title="Comparar escenarios" vineta="sello"
        actions={resultado && !comparacion.isPending
          ? (
            <ExportToolbar seccion="comparativo" buildReport={() => conVigencia(
              comparisonReport(resultado, apiEnv.mode === 'mock', serieComparada),
              motivoDesactualizado ? { etapa: 'comparacion', titulo: 'Comparar escenarios', ruta: '/comparativo', motivo: motivoDesactualizado } : undefined,
            )} />
          )
          : undefined}>
        El mismo caso con cada criterio: el haber de hoy, la diferencia y el retroactivo.
      </PageHeader>
      <ResumenDeDatos destino="comparativo" registros={registros} periodo={caso?.periodo_alta}
        comparacion={{ fuente, version, estimar: borrador.cobrado === 'estimado', haberes, simulado: Boolean(caso?.promedio_actualizado) }} />

      {!caso ? (
        <div className="surface grid gap-3 p-4 sm:p-6">
          <p className="m-0 text-base font-semibold text-slate-900">
            {incompleto ? 'Falta la solicitud completa del haber inicial.' : 'Primero cargá el caso.'}
          </p>
          <p className="m-0 text-sm text-slate-700">
            {incompleto
              ? 'Revisá los datos del afiliado, los servicios y las remuneraciones o el promedio. Conservamos los datos guardados para que completes lo que falta.'
              : 'El comparativo usa la misma solicitud que el haber inicial: los datos del afiliado, los servicios y las remuneraciones.'}
          </p>
          {faltante && <p className="m-0 text-sm font-semibold text-slate-900">{faltante.problema}</p>}
          <Link to="/caso" state={faltante ? { corregir: faltante } : undefined} className="inicio-primario justify-self-start">
            {incompleto ? 'Revisar los datos guardados' : 'Ir a la carga del caso'}
          </Link>
        </div>
      ) : (
        <Mesa mesa={mesa} id="comparativo" rehacer="Volver a comparar"
          datos={[
            { rotulo: 'Alta', valor: formatPeriodo(caso.periodo_alta) },
            borrador.fecha_reclamo !== '' && { rotulo: 'Reclamo', valor: formatIsoDate(borrador.fecha_reclamo) },
            borrador.fecha_liquidacion !== '' && { rotulo: 'Se liquida al', valor: formatIsoDate(borrador.fecha_liquidacion) },
            { rotulo: 'Lo que pagó ANSES', valor: borrador.cobrado === 'liquidacion' ? 'Lo cargado en Liquidación' : 'Estimado' },
            { rotulo: 'Escenarios', valor: modoEscenarios === 'personalizado' ? `${escenariosEditables.length} propios` : 'Los que propone Iusia' },
          ]}
          lectura={resultado && lecturaDelMayor(resultado)}
          formulario={<form noValidate onSubmit={enviar} className="surface no-print grid gap-4 p-4 sm:p-6" aria-label="Datos del comparativo">
          {Object.keys(errores).length > 0 && <ErrorSummary errors={errores} title={errores.cobrado ?? 'Revisá estos campos antes de comparar'} />}
          <p className="m-0 text-sm text-slate-700">
            Caso con alta en <span className="font-semibold tabular-amount">{formatPeriodo(caso.periodo_alta)}</span>
            {caso.remuneraciones?.length
              ? ` y ${caso.remuneraciones.length} remuneraciones.`
              : caso.promedio_actualizado ? ', con el promedio actualizado (modo simulación).' : '.'}{' '}
            <Link to="/caso" className="font-semibold text-link underline">Revisar la carga</Link>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <CaseInput id="comparativo-reclamo" label="Fecha del reclamo administrativo" type="date" value={borrador.fecha_reclamo} ayuda={ayudas.fechaReclamo}
              hint={igualQueEnLiquidacion('fecha_reclamo')
                ? 'La misma que en Liquidación. Fija los dos años que no prescriben.'
                : 'Fija los dos años que no prescriben. Vacía: lo que se reclamaría hoy.'} error={errores.fecha_reclamo}
              onChange={(fecha_reclamo) => editar({ fecha_reclamo })} />
            <CaseInput id="comparativo-liquidacion" label="Fecha de liquidación" type="date" value={borrador.fecha_liquidacion}
              hint={igualQueEnLiquidacion('fecha_liquidacion')
                ? 'La misma que en Liquidación. Hasta cuándo corren los intereses.'
                : 'Hasta cuándo corren los intereses. Vacía: el último día con tasa pasiva cargada.'} error={errores.fecha_liquidacion}
              onChange={(fecha_liquidacion) => editar({ fecha_liquidacion })} />
          </div>
          {regimen && (
            <div className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
              <p className="m-0 text-sm text-slate-700">
                El caso es del régimen <strong>{regimeLabels[regimen].toLowerCase()}</strong>. Con la remuneración del cargo, la comparación suma
                «Movilidad del régimen especial»; sin ella, compara solo con la movilidad general.
              </p>
              <SerieDelCargo id="comparativo-cargo" filas={serie} errors={errores} errorPath="remuneraciones_cargo"
                disabled={comparacion.isPending} base={caso.periodo_alta} hasta={hasta} delCese={cargoDelCese(calculo)}
                onChange={(filas) => { setSerie(filas); setErrores({}); comparacion.reset() }} />
            </div>
          )}
          {simultaneidad && (
            <p className="callout-banner is-warning m-0">
              El haber sale de la simultaneidad de la Ley 26.508: no hay una regla leída para moverlo con la remuneración del cargo, así que
              se compara solo con la movilidad general.
            </p>
          )}
          {prorrata && (
            <p className="callout-banner is-warning m-0">
              El haber sale de la prorrata tempore de la Ley 24.018 art. 10 bis: con más años en el régimen general, rige la movilidad
              general, así que no se compara con la del cargo.
            </p>
          )}
          <fieldset className="grid min-w-0 gap-2" aria-describedby={errores.cobrado ? 'comparativo-cobrado-error' : undefined}>
            <legend className="text-sm font-semibold text-slate-900">Lo que pagó ANSES</legend>
            <label className="comparativo-opcion">
              <input type="radio" name="comparativo-cobrado" className="size-4 accent-accent" checked={borrador.cobrado === 'estimado'}
                onChange={() => editar({ cobrado: 'estimado' })} />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium text-slate-900">
                  {modoEscenarios === 'personalizado'
                    ? `Estimarlo con el primer escenario («${estadoBase.nombreBase}»)`
                    : 'Estimarlo con el cálculo legal'}
                </span>
                <span className="text-xs text-slate-600">
                  {modoEscenarios === 'personalizado'
                    ? 'El haber inicial con los topes del 1.º escenario, movido con la movilidad legal de cada mes. Cambiar el orden cambia esta referencia.'
                    : 'El haber inicial con el índice oficial y los topes, movido con la movilidad legal de cada mes.'}
                </span>
              </span>
            </label>
            <label className="comparativo-opcion" data-desactivada={haberes.validos.length === 0 || undefined}>
              <input type="radio" name="comparativo-cobrado" className="size-4 accent-accent" checked={borrador.cobrado === 'liquidacion'}
                disabled={haberes.validos.length === 0} onChange={() => editar({ cobrado: 'liquidacion' })} />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium text-slate-900">Usar los haberes cargados en Liquidación</span>
                <span className="text-xs text-slate-600">
                  {haberes.validos.length
                    ? `${haberes.validos.length} ${haberes.validos.length === 1 ? 'mes' : 'meses'} con lo que cobró, de ${formatPeriodo(haberes.validos[0].periodo)} a ${formatPeriodo(haberes.validos.at(-1)!.periodo)}.`
                    : 'Liquidación todavía no tiene haberes percibidos.'}
                </span>
                {haberes.validos.length > 0 && (
                  <span className="text-xs font-medium text-slate-700">
                    {serieLiquidacion.etiqueta} · {serieLiquidacion.descripcion}
                  </span>
                )}
              </span>
            </label>
            {borrador.cobrado === 'liquidacion' && haberes.validos.length > 0 && (serieLiquidacion.estado === 'mixta' || serieLiquidacion.estado === 'estimada' || serieLiquidacion.estado === 'incompleta') && (
              <p role="note" className="callout-banner is-warning m-0 text-xs">
                <strong>{serieLiquidacion.etiqueta}.</strong> {serieLiquidacion.descripcion}
              </p>
            )}
            {haberes.validos.length === 0 && (
              <p className="m-0 text-xs text-slate-700">
                Para usar lo que cobró, <Link to="/liquidacion" className="font-semibold text-link underline">cargá los haberes en Liquidación</Link> y volvé: esta pantalla queda como está.
              </p>
            )}
            {pago && borrador.cobrado === 'estimado' && (
              <p className="callout-banner is-warning m-0">
                {pago}. Estimado con la movilidad general, el retroactivo no es el que se reclamaría: cargá lo que dicen los recibos.
              </p>
            )}
            {pago && (
              <PlanillaInput id="comparativo-cobrado-csv" title="Lo que cobró, desde una planilla" label="Elegir un archivo CSV de lo cobrado"
                columns="Columnas: período y monto de cada mes cobrado. Queda cargado en Liquidación."
                example={'08/2026\t1.566.791,20'} onBusy={() => undefined} onImport={sumarCobrado} />
            )}
            {errores.cobrado && <p id="comparativo-cobrado-error" role="alert" className="m-0 text-sm text-danger">{errores.cobrado}</p>}
          </fieldset>
          <EscenariosEditor
            modo={modoEscenarios}
            escenarios={escenariosEditables}
            cobrado={borrador.cobrado}
            estadoBase={estadoBase}
            regimen={regimen}
            tieneSerieCargo={Boolean(regimen && serie.length > 0)}
            propuestaAutomaticaVigente={propuestaAutomaticaVigente}
            motivoSinPropuesta={motivoSinPropuesta}
            siguienteId={borrador.siguiente_id ?? 0}
            baseReferenciaId={borrador.base_referencia?.id}
            descarteAutomaticoDisponible={descarteAutomatico?.escenarios.length ?? 0}
            ventanaTramos={ventanaTramos}
            disabled={comparacion.isPending}
            errores={errores}
            onPersonalizarDesdePropuesta={personalizarDesdePropuesta}
            onPersonalizarNuevo={personalizarNuevo}
            onVolverAutomatico={volverAutomatico}
            onRecuperarDescarteAutomatico={recuperarDescarteAutomatico}
            onChange={actualizarEscenarios}
          />
          <ResumenExcepciones
            resumen={excepcionesComparativo}
            versiones={versiones}
            onRestaurarVersion={restaurarVersion}
            avisoRestauracion={avisoRestauracion}
          />
          {errorApi && (isNoData(errorApi) ? (
            <NoDataNotice suggestion="Si el cese es anterior a 2009, cargá lo que cobró en Liquidación y elegí «Usar los haberes cargados en Liquidación».">
              <p className="m-0">{errorApi.mensaje}</p>
            </NoDataNotice>
          ) : (
            <div role="alert" className="callout-banner is-danger m-0 grid gap-1">
              <p className="m-0">{mensajeLegible(errorApi.mensaje)}</p>
              <DatosRechazados error={errorApi} puedeCorregir={['fecha_reclamo', 'fecha_liquidacion', 'remuneraciones_cargo', 'escenarios']}
                onCorregir={(campo, problema) => setErrores({ [campo]: problema })} enOtraPantalla={dondeSeCorrige} />
              <CodigoSolicitud error={errorApi} />
            </div>
          ))}
          {comparacion.isError && !errorApi && (
            <p role="alert" className="callout-banner is-danger m-0">No pudimos comunicarnos con el servidor de cálculo. Lo que cargaste sigue acá: volvé a intentar.</p>
          )}
          {Object.keys(errores).some((campo) => campo.startsWith('remuneraciones_cargo')) && (
            <p role="alert" className="m-0 text-sm font-medium text-rose-900">Revisá la remuneración del cargo antes de comparar.</p>
          )}
          <button type="submit" className="inicio-primario justify-self-end" aria-disabled={comparacion.isPending}>
            {comparacion.isPending ? 'Comparando…' : 'Comparar escenarios'}
          </button>
        </form>}>
      {resultado && !comparacion.isPending && (
        <>
          {apiEnv.mode === 'mock' && caso && caso.periodo_alta !== resultado.periodo_alta && (
            <p className="callout-banner is-warning m-0" role="note">
              Tu caso tiene alta en {formatPeriodo(caso.periodo_alta)}. En la demostración, los importes y el pase a
              Liquidación corresponden al ejemplo con alta en {formatPeriodo(resultado.periodo_alta)}.
            </p>
          )}
          {resultado.cobrado === 'estimado' && haberes.validos.length > 0 && (
            <p className="callout-banner is-warning m-0" role="note">
              Esta comparación estima lo que pagó ANSES. En Liquidación hay {haberes.validos.length === 1 ? '1 mes' : `${haberes.validos.length} meses`} con
              lo que cobró: elegí «Usar los haberes cargados en Liquidación» para que el retroactivo sea el del caso.
            </p>
          )}
          {motivoDesactualizado && (
            <p className="callout-banner is-warning m-0" role="status">
              {motivoDesactualizado} Estos resultados corresponden a la comparación anterior. Volvé a comparar antes de liquidar.
            </p>
          )}
          <ComparativoResults
            resultado={resultado}
            caso={{ regimen, calculo }}
            serieCobros={serieComparada}
            desactualizado={Boolean(motivoDesactualizado)}
            onPersonalizarPropuesta={modoEscenarios === 'automatico' && propuestaAutomaticaVigente ? personalizarDesdePropuesta : undefined}
          />
        </>
      )}
        </Mesa>
      )}
      {comparacion.isPending && <CalculatingState label="Calculando cada escenario" />}
    </div>
  )
}
