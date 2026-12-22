import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Calculator, RefreshCw } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField } from '../../lib/caso/caseStore'
import { contractMoney, optionalNonNegativeMoney } from '../../lib/contractFields'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatDecimal, formatIsoDate, formatPeriodo } from '../../lib/format'
import { ayudas } from '../caso/ayudas'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import { benefits, criteria, type CaseDetails, type CaseRequest, type PayInput } from '../caso/caseDraft'
import { tieneLasDosClases } from '../caso/dosPromedios'
import { PromedioAutonomoInput } from '../caso/PromedioAutonomoInput'
import { detallePromedio, promedioDeAutonomo } from '../haber-inicial/caseSummaryData'
import { prepararEstimacion, type ViaDeJubilacion } from './estimacion'

type Resultado = components['schemas']['HaberInicialResultado']

const topes: Partial<Record<Resultado['tope_aplicado'], string>> = {
  minimo: 'Es el haber mínimo: la cuenta daba menos.',
  maximo: 'Es el haber máximo: la cuenta daba más.',
}

/**
 * Cuánto cobraría por la vía que se cumple (T-216, observación B25). Lo calcula `/v1/haber-inicial`, como el paso
 * siguiente: acá no se hace ninguna cuenta. Se vuelve a pedir si cambia un dato y no se guarda con el caso, así no puede
 * quedar viejo.
 */
export function EstimacionDelHaber({ evaluada, via, alta, datos, onContinuar }: {
  evaluada: components['schemas']['DerechoSolicitud']
  via: ViaDeJubilacion
  alta: string
  datos: CaseDetails
  onContinuar: () => void
}) {
  const [modo, setModo] = useCaseField<'mensual' | 'simulacion'>('carga.modo', 'mensual')
  const [modoPromedio] = useCaseField<'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'>('carga.modo_promedio', 'ultimas_120_remuneraciones')
  const [promedio, setPromedio] = useCaseField('carga.promedio', '')
  const [promedioAutonomo, setPromedioAutonomo] = useCaseField('carga.promedio_autonomo', '')
  const [remuneraciones] = useCaseField<PayInput[]>('carga.remuneraciones', [])
  const [regimen] = useCaseField<{ regimen?: string } | undefined>('carga.regimen', undefined)
  const [, setGuardada] = useCaseField<unknown>('carga.solicitud', undefined)
  const [escrito, setEscrito] = useState(promedio)
  const [escritoAutonomo, setEscritoAutonomo] = useState(promedioAutonomo)
  const [errores, setErrores] = useState<{ promedio?: string; autonomo?: string }>({})
  const titulo = useId()

  const { solicitud, falta } = prepararEstimacion({
    evaluada, via, alta, datos, base: { modo, modoPromedio, promedio, promedioAutonomo, remuneraciones }, regimen: regimen?.regimen,
  })
  // Sin remuneraciones, la base se escribe acá mismo. Queda en el caso: al continuar no hay que repetirla.
  const dosClases = tieneLasDosClases(evaluada.servicios)
  const pideElPromedio = falta !== 'regimen' && (modo === 'simulacion' || remuneraciones.length === 0)

  function estimar(event: FormEvent) {
    event.preventDefault()
    const leido = contractMoney.safeParse(escrito)
    const autonomo = optionalNonNegativeMoney.safeParse(dosClases ? escritoAutonomo : '')
    setErrores({ promedio: leido.error?.issues[0].message, autonomo: autonomo.error?.issues[0].message })
    if (!leido.success || !autonomo.success) return
    setModo('simulacion')
    setPromedio(escrito)
    if (dosClases) setPromedioAutonomo(escritoAutonomo)
    setGuardada(undefined)
  }

  return (
    <section aria-labelledby={titulo} className="surface derecho-estimacion">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="surface-icon" aria-hidden="true"><Calculator size={17} strokeWidth={1.8} /></span>
        <h3 id={titulo} className="m-0 text-base font-semibold text-slate-900">Haber estimado</h3>
        <StatusPill tone="prescribed">{benefits[via]}</StatusPill>
      </div>

      {solicitud && <Importe solicitud={solicitud} onContinuar={onContinuar} />}
      {falta === 'regimen' && (
        <p className="m-0 max-w-prose text-slate-700">
          El caso tiene cargado un régimen especial y esta consulta evalúa el general. El haber de ese régimen se calcula en el paso siguiente.
        </p>
      )}
      {falta === 'incompleta' && (
        <div className="grid justify-items-start gap-3">
          <p className="m-0 max-w-prose text-slate-700">Para estimarlo, completá la base: hay importes o períodos sin cargar.</p>
          <button type="button" className={`${secondaryButton} no-print`} onClick={onContinuar}>Revisar la carga <ArrowRight aria-hidden="true" size={15} /></button>
        </div>
      )}
      {falta === 'base' && (
        <p className="m-0 max-w-prose text-slate-700">
          Para saber cuánto cobraría falta la base. Importá la Historia Laboral arriba, cargá las remuneraciones en el paso siguiente o escribí el promedio, si ya lo tenés.
        </p>
      )}

      {pideElPromedio && (
        <form noValidate className="derecho-estimacion-base no-print" onSubmit={estimar}>
          <CaseInput id="derecho-promedio" label={falta ? (dosClases ? 'Promedio en dependencia' : 'Promedio actualizado') : `Probar con otro promedio${dosClases ? ' en dependencia' : ''}`}
            inputMode="decimal" ayuda={ayudas.promedio}
            hint={`${dosClases ? 'Ya actualizado al cese. ' : ''}Importe en pesos sin separador de miles. Admite coma o punto decimal.`}
            value={escrito} error={errores.promedio}
            onChange={(valor) => { setEscrito(valor); setErrores((previos) => ({ ...previos, promedio: undefined })) }} />
          {dosClases && (
            <PromedioAutonomoInput id="derecho-promedio-autonomo" value={escritoAutonomo} error={errores.autonomo}
              onChange={(valor) => { setEscritoAutonomo(valor); setErrores((previos) => ({ ...previos, autonomo: undefined })) }} />
          )}
          <button type="submit" className={secondaryButton}>{falta === 'base' ? 'Estimar el haber' : 'Volver a estimar'}</button>
        </form>
      )}

      {solicitud && datos.fecha_cese && datos.fecha_cese !== solicitud.fecha_cese && (
        <p className="m-0 max-w-prose text-sm text-slate-700">
          La estimación usa la fecha evaluada, {formatIsoDate(solicitud.fecha_cese)}. El caso tiene cargado el cese el {formatIsoDate(datos.fecha_cese)}: al continuar se calcula con esa.
        </p>
      )}
    </section>
  )
}

function Importe({ solicitud, onContinuar }: { solicitud: CaseRequest; onContinuar: () => void }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['derecho', 'estimacion', solicitud],
    queryFn: ({ signal }) => apiClient.POST('/v1/haber-inicial', { body: solicitud, signal }),
    retry: false,
    // Son datos del caso: no quedan en memoria al salir de la pantalla.
    gcTime: 0,
  })
  const resultado = data?.data
  const rechazo = data?.error

  if (isPending) return <p role="status" className="m-0 text-slate-700">Calculando el haber…</p>
  if (isError || (!resultado && !rechazo)) {
    return (
      <div role="alert" className="grid justify-items-start gap-3">
        <p className="m-0 max-w-prose text-slate-700">No pudimos estimar el haber. La evaluación de los requisitos sigue siendo válida.</p>
        <button type="button" className={`${secondaryButton} no-print`} onClick={() => void refetch()}><RefreshCw aria-hidden="true" size={15} /> Volver a intentar</button>
      </div>
    )
  }
  if (rechazo) {
    return (
      <div role="alert" className="callout-banner is-warning m-0 grid justify-items-start gap-2">
        <p className="m-0"><strong>No se puede estimar con estos datos.</strong> {mensajeLegible(rechazo.mensaje)}</p>
        <CodigoSolicitud error={rechazo} />
        <button type="button" className={`${secondaryButton} no-print`} onClick={onContinuar}>Completar en la carga <ArrowRight aria-hidden="true" size={15} /></button>
      </div>
    )
  }
  return <Estimado resultado={resultado!} solicitud={solicitud} />
}

function Estimado({ resultado, solicitud }: { resultado: Resultado; solicitud: CaseRequest }) {
  const incumplido = resultado.requisitos.find(({ cumple }) => !cumple)
  // Las dos cuentas parten de los mismos datos. Si alguna vez no coinciden, un importe daría por hecho lo que no está.
  if (incumplido) {
    return <p role="alert" className="callout-banner is-warning m-0">Al calcular el haber no se cumple «{incumplido.requisito}»: {incumplido.detalle} Revisalo en el paso siguiente.</p>
  }
  const { haber_inicial: haber, total_mensual: total, neto_estimado: neto, tasa_sustitucion: tasa } = resultado
  const promedio = detallePromedio(resultado)
  const avisos = [...new Set([...resultado.advertencias, ...(neto?.advertencias ?? [])])]
  return (
    <div className="grid min-w-0 gap-4">
      <div role="status" className="grid gap-1">
        <MoneyDisplay amount={haber} className="derecho-estimacion-importe" />
        <span className="text-sm text-slate-700">
          Primer haber en {formatPeriodo(solicitud.periodo_alta)}, antes de descuentos{solicitud.criterio_actualizacion === 'judicial_isbic' && <>. {criteria.judicial_isbic}</>}.
          {topes[resultado.tope_aplicado] && <> {topes[resultado.tope_aplicado]}</>}
        </span>
      </div>
      <dl className="derecho-estimacion-datos">
        {total && total !== haber && <div><dt>Cobro del mes</dt><dd><MoneyDisplay amount={total} /></dd><dd>Con los adicionales de ese mes</dd></div>}
        {neto && <div><dt>En mano</dt><dd><MoneyDisplay amount={neto.neto} /></dd><dd>Estimado, después del aporte a PAMI</dd></div>}
        <div>
          <dt>Promedio actualizado</dt><dd><MoneyDisplay amount={resultado.promedio_actualizado} /></dd>
          <dd>{promedio}{tasa && <>{promedio && '. '}El haber es el {formatDecimal(tasa)} % {promedioDeAutonomo(resultado) ? 'del promedio en dependencia' : 'del promedio'}</>}</dd>
        </div>
      </dl>
      {avisos.length > 0 && (
        <details className="avisos-plegados text-sm text-slate-700">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-slate-900">Qué tener en cuenta</summary>
          <ul className="m-0 grid list-disc gap-1 ps-5">{avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}</ul>
        </details>
      )}
      <p className="m-0 max-w-prose text-sm text-slate-700">
        Es una estimación con los datos declarados. Cada paso, con su norma y su fuente, está en el cálculo del primer haber.
      </p>
    </div>
  )
}
