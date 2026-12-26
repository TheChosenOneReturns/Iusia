import '../../styles/comparativo.css'
import { AlertTriangle, ArrowRight, ChevronDown, Info, Trophy, XCircle } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { Marcado } from '../../components/ui/Marcado'
import { StatusPill } from '../../components/ui/StatusPill'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { escenariosDelComparativo } from '../../lib/criterios'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { TablaPlegada } from '../../components/ui/TablaPlegada'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import type { SpecialRegime } from '../caso/specialRegime'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import type { ResumenSerieCobros } from '../liquidacion/serieCobros'
import { QuitasPorAlternativa } from '../topes/QuitasPorAlternativa'
import { TopesDelHaber } from '../topes/TopesDelHaber'
import { BonoMesPorMes, BonoPorEscenario } from './BonoPorEscenario'
import { paseALiquidacion, type ComparativoResultado, type EscenarioComparado } from './comparativoDraft'
import { cambioContandoElBono, conSigno, porcentaje, subeOBaja } from './importes'

/**
 * El ancho de cada barra es la proporción del total de su escenario sobre el mayor: solo coloca en pantalla los
 * importes que dio la API (DESIGN.md §2, el frontend no calcula montos).
 */
function anchoDeBarra(total: string, mayor: number) {
  const valor = Number(total)
  if (!(mayor > 0) || !(valor > 0)) return '0%'
  return `${Math.max(2, Math.round((valor / mayor) * 100))}%`
}

function Fila({
  escenario,
  mayor,
  esMayor,
  esBaseEstimada,
  hasta,
}: {
  escenario: EscenarioComparado
  mayor: number
  esMayor: boolean
  esBaseEstimada: boolean
  hasta: string
}) {
  const pillBase = esBaseEstimada ? (
    <StatusPill tone={escenario.criterio_actualizacion === 'oficial' ? 'official' : 'warning'}>Base estimada</StatusPill>
  ) : null
  if (!escenario.disponible) {
    return (
      <tr className="comparativo-fila is-no-disponible">
        <th scope="row">
          <span className="comparativo-nombre">
            {escenario.nombre}
            {pillBase}
          </span>
        </th>
        <td colSpan={4} className="text-sm text-slate-700">
          <span className="inline-flex items-center gap-1.5"><XCircle aria-hidden="true" size={14} /> No se pudo calcular.</span>{' '}
          {escenario.motivo}
        </td>
      </tr>
    )
  }
  const total = escenario.totales!.total
  return (
    <tr className="comparativo-fila" data-mayor={esMayor || undefined} data-base={esBaseEstimada || undefined}>
      <th scope="row">
        <span className="comparativo-nombre">
          {escenario.nombre}
          {pillBase}
          {esMayor && <StatusPill tone="positive" icon={Trophy}>Mayor retroactivo</StatusPill>}
        </span>
        <span className="comparativo-descripcion">{escenario.descripcion}</span>
      </th>
      <td className="tabular-amount" data-label="Haber inicial">{formatPesos(escenario.haber_inicial!)}</td>
      <td className="tabular-amount" data-label={`Haber en ${hasta}`}>{formatPesos(escenario.haber_final!)}</td>
      <td className="tabular-amount" data-label="Diferencia por mes">
        {conSigno(escenario.diferencia_mensual!)}
        {escenario.diferencia_porcentual && <span className="comparativo-porcentaje">{porcentaje(escenario.diferencia_porcentual)}</span>}
      </td>
      <td className="comparativo-total" data-label="Retroactivo con intereses">
        <MoneyDisplay amount={total} />
        <span className="comparativo-barra" aria-hidden="true"><span style={{ inlineSize: anchoDeBarra(total, mayor) }} /></span>
      </td>
    </tr>
  )
}

/** El régimen del caso y el haber calculado: de ahí salen los importes que Liquidación necesita para moverlo (T-126). */
type Caso = { regimen?: SpecialRegime; calculo?: InitialCalculation }

function Detalle({ resultado, escenario, caso, conPase, mayor, esMayor, esBaseEstimada }: {
  resultado: ComparativoResultado; escenario: EscenarioComparado; caso: Caso; conPase: boolean; mayor: number; esMayor: boolean; esBaseEstimada: boolean
}) {
  const base = esBaseEstimada && (
    <StatusPill tone={escenario.criterio_actualizacion === 'oficial' ? 'official' : 'warning'}>Base estimada</StatusPill>
  )
  const pase = paseALiquidacion(resultado, escenario, caso)
  if (!escenario.disponible || !pase) {
    return (
      <div className="carrera-fila is-no-disponible">
        <span className="carrera-nombre">{escenario.nombre} {base}</span>
        <span className="text-sm text-slate-700"><XCircle aria-hidden="true" size={14} className="inline align-text-bottom" /> No se pudo calcular. {escenario.motivo}</span>
      </div>
    )
  }
  const { totales, tope } = escenario
  const total = Number(totales!.total)
  return (
    <details className="carrera-fila comparativo-detalle" data-mayor={esMayor || undefined}>
      <summary className="carrera-resumen">
        <span className="carrera-nombre">
          <span>{escenario.nombre}</span> {base}
          {esMayor && <StatusPill tone="positive" icon={Trophy}>Mayor retroactivo</StatusPill>}
        </span>
        {esMayor
          ? <Marcado forma="rodea" clave="comparativo" espera={700}><MoneyDisplay amount={totales!.total} className="carrera-importe" /></Marcado>
          : <MoneyDisplay amount={totales!.total} className="carrera-importe" />}
        <span className="carrera-barra" aria-hidden="true" style={{ inlineSize: anchoDeBarra(totales!.total, mayor) }}>
          <i style={{ flexGrow: total > 0 ? Number(totales!.capital) / total : 1 }} /><i style={{ flexGrow: total > 0 ? Number(totales!.intereses) / total : 0 }} />
        </span>
        <span className="carrera-nota">
          <span>
            <span className="whitespace-nowrap">{conSigno(escenario.diferencia_mensual!)} por mes</span> · <span className="whitespace-nowrap">haber en {formatPeriodo(resultado.periodo_hasta)} {formatPesos(escenario.haber_final!)}</span>
          </span>
          <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
        </span>
      </summary>
      <div className="carrera-detalle">
        <p className="m-0 text-sm text-slate-700">{escenario.descripcion}</p>
        <dl className="verdict-kpis m-0 sm:grid-cols-2 lg:grid-cols-4">
          <div className="verdict-kpi is-official">
            <dt className="text-sm font-medium text-slate-600">Capital</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.capital} /></dd>
          </div>
          <div className="verdict-kpi is-judicial">
            <dt className="text-sm font-medium text-slate-600">Intereses</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.intereses} /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Total</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={totales!.total} /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Mayor quita del tope</dt>
            <dd className="m-0 flex flex-wrap items-center gap-2 text-lg">
              <span className="tabular-amount font-semibold">{tope!.quita_maxima.replace('.', ',')} %</span>
              {tope!.supera_umbral && <StatusPill tone="warning">Llega al 15 %</StatusPill>}
            </dd>
            {tope!.maxima && (
              <dd className="m-0 text-sm text-slate-600">
                {formatPeriodo(tope!.maxima.periodo)}: <span className="whitespace-nowrap">{formatPesos(tope!.maxima.perdida)}</span> de{' '}
                <span className="whitespace-nowrap">{formatPesos(tope!.maxima.base)}</span>
                {!tope!.aplicado && ', sin descontar'}
              </dd>
            )}
          </div>
        </dl>
        {escenario.advertencias && escenario.advertencias.length > 0 && (
          <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700" aria-label={`Avisos de ${escenario.nombre}`}>
            {escenario.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        )}
        {escenario.topes_del_haber
          ? <TopesDelHaber topes={escenario.topes_del_haber} alternativa={escenario.nombre} />
          : tope!.meses_con_quita !== undefined && (
            <p className="m-0 text-sm text-slate-700">
              El haber inicial no se forma con los topes del régimen general: sale de un régimen especial o en proporción con una caja profesional.
            </p>
          )}
        <BonoMesPorMes resultado={resultado} escenario={escenario} />
        <StepTraceList steps={escenario.trazabilidad ?? []} />
        {conPase && (
          <div className="no-print flex flex-wrap items-center gap-3">
            <ShellLink to="/liquidacion" state={{ ...pase, versionDatos: resultado.version_datos, escenario: escenario.nombre }} className="boton-principal">
              Liquidar este escenario <ArrowRight aria-hidden="true" size={16} />
            </ShellLink>
            {tope!.maxima && (
              <ShellLink to="/liquidacion" className="text-link text-sm font-semibold"
                state={{ ...pase, versionDatos: resultado.version_datos, escenario: escenario.nombre, mes: tope!.maxima.periodo }}>
                Liquidar y abrir {formatPeriodo(tope!.maxima.periodo)}
              </ShellLink>
            )}
            <span className="text-xs text-slate-600">
              {pase.regimen_especial
                ? 'Lleva el haber inicial, la movilidad del régimen con la serie del cargo y las fechas a Liquidación. Ahí se ve cómo sale cada mes.'
                : 'Lleva el haber inicial, los tramos, el tope y las fechas a Liquidación, para sumar lo cobrado y los pagos.'}
            </span>
          </div>
        )}
      </div>
    </details>
  )
}

export function ComparativoResults({
  resultado,
  caso = {},
  serieCobros,
  desactualizado = false,
  embedded = false,
  entregar,
  onPersonalizarPropuesta,
}: {
  resultado: ComparativoResultado
  caso?: Caso
  serieCobros?: ResumenSerieCobros
  desactualizado?: boolean
  /** Dentro del expediente para imprimir: sin foco ni pases a Liquidación. */
  embedded?: boolean
  /** «Entregar», en el renglón del título: encima de la placa, como en las demás pantallas. */
  entregar?: ReactNode
  onPersonalizarPropuesta?: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (!embedded) heading.current?.focus() }, [resultado, embedded])
  const disponibles = resultado.escenarios.filter((e) => e.disponible)
  const mayor = resultado.escenarios.find((e) => e.nombre === resultado.mayor_total)
  const conElBono = mayor && cambioContandoElBono(mayor)
  const mayorTotal = Math.max(0, ...disponibles.map((e) => Number(e.totales!.total)))
  const hasta = formatPeriodo(resultado.periodo_hasta)
  const baseEstimada = resultado.cobrado === 'estimado' ? resultado.escenarios[0] : undefined
  const textoBaseEstimada = baseEstimada && baseEstimada.nombre !== 'Cálculo legal'
    ? `estimado con «${baseEstimada.nombre}» (1.º escenario).`
    : 'estimado con el cálculo legal.'
  const pillCobrado = resultado.cobrado === 'estimado'
    ? 'Cobrado estimado'
    : serieCobros?.etiquetaCorta ?? 'Cobrado informado'
  const descripcionCobrado = resultado.cobrado === 'estimado'
    ? textoBaseEstimada
    : serieCobros?.estado === 'documentada'
      ? 'según recibos confirmados.'
      : serieCobros?.estado === 'mixta'
        ? 'según una serie mixta (incluye períodos estimados por movilidad).'
        : serieCobros?.estado === 'estimada'
          ? 'según cobros estimados por movilidad (sin recibos confirmados).'
          : serieCobros?.estado === 'incompleta'
            ? 'con una serie incompleta o modificada (no documentada).'
            : 'según los haberes informados.'
  const advertenciaSerie = resultado.cobrado === 'informado'
    && serieCobros
    && (serieCobros.estado === 'mixta' || serieCobros.estado === 'estimada' || serieCobros.estado === 'incompleta')
    ? serieCobros
    : undefined

  return (
    <div className="grid min-w-0 gap-5">
      {entregar && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="surface-heading m-0">Resultado de la comparación</h2>
          {entregar}
        </div>
      )}
      <section aria-labelledby="comparativo-veredicto" className="surface overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={heading} tabIndex={-1} id="comparativo-veredicto" className="placa-rotulo m-0">
              {mayor ? 'El escenario que más paga' : 'Ningún escenario da retroactivo'}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">Datos {formatPeriodo(resultado.version_datos)}</StatusPill>
              <StatusPill tone="ink">{pillCobrado}</StatusPill>
            </div>
          </div>
          {mayor ? (
            <>
              <VerdictAmount amount={mayor.totales!.total} source={resultado} />
              <VerFundamento titulo={`Retroactivo · ${mayor.nombre}`} importe={mayor.totales!.total}
                paso={pasoDelImporte(mayor.trazabilidad ?? [], mayor.totales!.total)}
                nota={baseEstimada
                  ? baseEstimada.nombre !== 'Cálculo legal'
                    ? `Lo que pagó ANSES está estimado con «${baseEstimada.nombre}». Con los recibos, la diferencia puede cambiar.`
                    : 'Lo que pagó ANSES está estimado con el cálculo legal. Con los recibos, la diferencia puede cambiar.'
                  : undefined}
                periodo={`Hasta ${hasta}, con intereses al ${formatIsoDate(resultado.fecha_liquidacion)}`} versionDatos={resultado.version_datos}
                criterios={resultado.criterios} pasos={mayor.trazabilidad?.length}
                onVerPasos={() => document.getElementById('comparativo-detalles')?.scrollIntoView?.({ block: 'start' })} />
              <p className="m-0 text-base font-semibold text-white">{mayor.nombre}</p>
              <p className="m-0 text-sm text-white/85">
                {conSigno(mayor.diferencia_mensual!)} por mes en {hasta}
                {mayor.diferencia_porcentual && ` (${porcentaje(mayor.diferencia_porcentual)})`}
                {' · '}reclamo del {formatIsoDate(resultado.fecha_reclamo)}, intereses al {formatIsoDate(resultado.fecha_liquidacion)}
              </p>
              {conElBono !== undefined && (
                <p className="m-0 text-sm text-white/85">
                  Contando el bono, lo que se cobra por mes <span className="whitespace-nowrap">{subeOBaja(conElBono, 'no cambia')}</span>.
                </p>
              )}
              <p className="m-0 text-sm text-white/80">
                Mayor importe calculado con los supuestos elegidos. No constituye recomendación profesional ni evalúa la viabilidad procesal del reclamo.
              </p>
            </>
          ) : (
            <p className="m-0 text-sm text-white/85">
              Con los escenarios que aplican al caso, el haber de {hasta} no supera lo que paga ANSES.
            </p>
          )}
        </div>
      </section>

      {advertenciaSerie && (
        <section role="note" className="callout-banner is-warning m-0 grid gap-1">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
            <h3 className="m-0 subtitulo">{advertenciaSerie.etiqueta}</h3>
          </div>
          <p className="m-0 text-sm">{advertenciaSerie.descripcion}</p>
        </section>
      )}

      <section aria-labelledby="comparativo-escenarios" className="surface grid min-w-0 gap-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 id="comparativo-escenarios" className="surface-heading m-0">Escenarios</h2>
            <p className="m-0 text-sm text-slate-700">
              Lo que pagó ANSES en {hasta}: <span className="font-semibold tabular-amount">{formatPesos(resultado.cobrado_final)}</span>
              {`, ${descripcionCobrado}`}
            </p>
          </div>
          {onPersonalizarPropuesta && !desactualizado && (
            <button
              type="button"
              className="boton no-print"
              onClick={onPersonalizarPropuesta}
            >
              Duplicar o editar estos escenarios
            </button>
          )}
        </div>
        <div id="comparativo-detalles" className="carrera" data-asoma>
          {resultado.escenarios.map((escenario, index) => (
            <Detalle key={escenario.nombre} resultado={resultado} escenario={escenario} caso={caso} conPase={!desactualizado && !embedded}
              mayor={mayorTotal} esMayor={escenario.nombre === resultado.mayor_total} esBaseEstimada={resultado.cobrado === 'estimado' && index === 0} />
          ))}
          <p className="carrera-clave" aria-hidden="true"><i /> Capital <i /> Intereses</p>
        </div>
        {resultado.no_aplican.length > 0 && (
          <div className="comparativo-no-aplican">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Info aria-hidden="true" size={15} /> No se comparan</span>
            <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700">
              {resultado.no_aplican.map(({ nombre, motivo }) => <li key={nombre}><span className="font-medium text-slate-900">{nombre}:</span> {motivo}</li>)}
            </ul>
          </div>
        )}
        <TablaPlegada rotulo="Ver los escenarios en una tabla" abierta={embedded}>
          <div className="comparativo-tabla-wrap">
            <table className="data-table comparativo-tabla" aria-labelledby="comparativo-escenarios">
              <thead>
                <tr>
                  <th scope="col">Escenario</th>
                  <th scope="col">Haber inicial</th>
                  <th scope="col">Haber en {hasta}</th>
                  <th scope="col">Diferencia por mes</th>
                  <th scope="col">Retroactivo con intereses</th>
                </tr>
              </thead>
              <tbody>
                {resultado.escenarios.map((escenario, index) => (
                  <Fila
                    key={escenario.nombre}
                    escenario={escenario}
                    mayor={mayorTotal}
                    esMayor={escenario.nombre === resultado.mayor_total}
                    esBaseEstimada={resultado.cobrado === 'estimado' && index === 0}
                    hasta={hasta}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </TablaPlegada>
      </section>

      <QuitasPorAlternativa escenarios={resultado.escenarios} />

      <BonoPorEscenario resultado={resultado} />

      {resultado.advertencias.length > 0 && (
        <div className="callout-banner is-warning grid gap-1.5" role="note">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle aria-hidden="true" size={16} /> A tener en cuenta</span>
          <ul className="m-0 grid gap-1 ps-5 text-sm">
            {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      <section aria-labelledby="comparativo-trazabilidad" className="surface grid gap-3 p-4 sm:p-6">
        <h2 id="comparativo-trazabilidad" className="surface-heading m-0">Lo que pagó ANSES</h2>
        <p className="m-0 text-sm text-slate-600">
          Esta comparación contrasta el haber ordinario mensual. El suplemento del art. 125 bis, subsidios o bonos, pagos reconocidos, pagos a cuenta y el aporte al INSSJP se liquidan sin duplicaciones en Liquidación.
        </p>
        <StepTraceList steps={resultado.trazabilidad} />
      </section>

      {resultado.criterios?.length !== 0 ? (
        <div className="surface grid gap-3 p-4 sm:p-6">
          <CriteriosAplicados criterios={resultado.criterios} escenarios={escenariosDelComparativo(resultado)} />
        </div>
      ) : null}
    </div>
  )
}
