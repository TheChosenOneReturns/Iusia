import { AlertTriangle, ArrowLeft, ArrowRight, CalendarClock, ChartColumn, CheckCircle2, Table2, Trophy, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { FechasDeCeseGrafico } from './FechasDeCeseGrafico'
import { Vistas } from '../../components/ui/Vistas'
import { admiteFechasDeCese, compararFechasDeCese, type FechaDeCese, type FechasDeCese } from './fechasDeCese'

type Request = components['schemas']['HaberInicialSolicitud']

/** Cero va sin signo; lo demás, con «+» o «−» como llega de la API. Solo da formato: no calcula. */
const esCero = (valor: string) => !/[1-9]/.test(valor)
const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)
const variacion = (valor: string) => (esCero(valor) ? 'sin ajuste en el mes' : `+${valor.replace('.', ',')} % en el mes`)

/**
 * La barra divergente solo coloca la diferencia que dio la API en proporción a la mayor diferencia, hacia la derecha si
 * paga más que la fecha cargada y hacia la izquierda si paga menos (DESIGN.md §2: el frontend no calcula montos).
 */
function Barra({ diferencia, escala }: { diferencia: string; escala: number }) {
  const valor = Number(diferencia)
  const ancho = escala > 0 && valor !== 0 ? Math.max(2, Math.round((Math.abs(valor) / escala) * 50)) : 0
  return (
    <span className="fechas-cese-barra" aria-hidden="true">
      {ancho > 0 && <span data-signo={valor > 0 ? 'mas' : 'menos'} style={{ inlineSize: `${ancho}%` }} />}
    </span>
  )
}

function Fila({ fecha, escala, comparacion }: { fecha: FechaDeCese; escala: number; comparacion: string }) {
  const faltante = fecha.requisitos.find(({ cumple }) => !cumple)
  return (
    <tr className="fechas-cese-fila" data-mejor={fecha.mejor || undefined} data-cargada={fecha.cargada || undefined}>
      <th scope="row">
        <span className="fechas-cese-fecha">
          <time dateTime={fecha.fecha_cese} className="tabular-amount">{formatIsoDate(fecha.fecha_cese)}</time>
          {fecha.mejor && <StatusPill tone="positive" icon={Trophy}>La que más paga</StatusPill>}
          {fecha.cargada && <StatusPill tone="ink">La cargada</StatusPill>}
        </span>
        <span className="fechas-cese-alta">Alta en {formatPeriodo(fecha.periodo_alta)}</span>
      </th>
      <td data-label="Índice que toma">
        <span className="tabular-amount">{formatPeriodo(fecha.indice.periodo)}</span>
        <span className="fechas-cese-variacion" data-salto={!esCero(fecha.indice.variacion) || undefined}>{variacion(fecha.indice.variacion)}</span>
      </td>
      <td className="tabular-amount" data-label="Haber inicial">{formatPesos(fecha.haber_inicial)}</td>
      <td className="tabular-amount" data-label={`Haber en ${comparacion}`}>{formatPesos(fecha.haber_comparable)}</td>
      <td className="fechas-cese-diferencia" data-label="Contra la cargada">
        <span className="tabular-amount">{fecha.cargada ? '—' : conSigno(fecha.diferencia)}</span>
        <Barra diferencia={fecha.diferencia} escala={escala} />
      </td>
      <td data-label="Requisitos">
        {fecha.cumple_requisitos
          ? <StatusPill tone="positive" icon={CheckCircle2}>Cumple</StatusPill>
          : <StatusPill tone="danger" icon={XCircle}>{faltante ? `No cumple: ${faltante.requisito.toLowerCase()}` : 'No cumple'}</StatusPill>}
      </td>
    </tr>
  )
}

const COMO_SE_COMPARA = 'El índice que actualiza las remuneraciones toma el mes que sigue al cese y sube cada tres meses: un cese el último día de febrero, mayo, agosto o noviembre toma el ajuste nuevo y uno el día anterior, no. Iusia recalcula el haber con el cese el último día de cada uno de los 12 meses que terminan en el del cese cargado, con los mismos datos, y los lleva a un mismo mes para compararlos.'

function Resultado({ resultado }: { resultado: FechasDeCese }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [resultado])
  const mejor = resultado.fechas.find((f) => f.mejor)
  const [leida, setLeida] = useState(() => Math.max(0, resultado.fechas.findIndex((f) => (mejor ? f.mejor : f.cargada))))
  const fecha = resultado.fechas[leida] ?? resultado.fechas[0]
  // Al recorrer el gráfico, la cuenta de abajo cambia cuando se deja quieto en una fecha.
  const espera = useRef(0)
  const leerLuego = (indice: number) => {
    window.clearTimeout(espera.current)
    espera.current = window.setTimeout(() => setLeida(indice), 280)
  }
  useEffect(() => () => window.clearTimeout(espera.current), [])
  const comparacion = formatPeriodo(resultado.periodo_comparacion)
  const escala = Math.max(0, ...resultado.fechas.map((f) => Math.abs(Number(f.diferencia))))

  return (
    <div className="grid min-w-0 gap-4">
      <div className="fechas-cese-veredicto" data-mejor={mejor ? (mejor.cargada ? 'cargada' : 'otra') : 'ninguna'}>
        <h3 ref={heading} tabIndex={-1} className="m-0 flex items-center gap-2 subtitulo">
          {mejor ? <Trophy aria-hidden="true" size={16} /> : <XCircle aria-hidden="true" size={16} />}
          {mejor
            ? mejor.cargada ? 'La fecha cargada es la que más paga' : `Conviene cesar el ${formatIsoDate(mejor.fecha_cese)}`
            : 'Ninguna fecha cumple los requisitos'}
        </h3>
        <p className="m-0 text-sm prose-measure">{resultado.explicacion}</p>
        {mejor && !mejor.cargada && resultado.primera_con_derecho && (
          <p className="m-0 text-sm">Primera fecha con derecho: <strong className="tabular-amount">{formatIsoDate(resultado.primera_con_derecho)}</strong>.</p>
        )}
      </div>

      <Vistas rotulo="Cómo ver las fechas" vistas={[
        ...(resultado.fechas.length > 1 ? [{
          id: 'grafico', nombre: 'Gráfico', icono: ChartColumn, soloPantalla: true,
          contenido: <FechasDeCeseGrafico key={resultado.version_datos + resultado.periodo_comparacion + resultado.fechas.length} resultado={resultado} onElegir={leerLuego} />,
        }] : []),
        {
          id: 'tabla', nombre: 'Tabla', icono: Table2,
          contenido: (
            <>
            <p id="fechas-cese-tabla-titulo" className="m-0 text-sm font-semibold text-slate-900">
              Haber con cada fecha de cese, llevado a {comparacion} con la movilidad legal
            </p>
            <div className="fechas-cese-tabla-wrap">
              <table className="data-table fechas-cese-tabla" aria-labelledby="fechas-cese-tabla-titulo">
                <thead>
                  <tr>
                    <th scope="col">Fecha de cese</th>
                    <th scope="col">Índice que toma</th>
                    <th scope="col">Haber inicial</th>
                    <th scope="col">Haber en {comparacion}</th>
                    <th scope="col">Contra la cargada</th>
                    <th scope="col">Requisitos</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.fechas.map((fecha) => <Fila key={fecha.fecha_cese} fecha={fecha} escala={escala} comparacion={comparacion} />)}
                </tbody>
              </table>
            </div>
            </>
          ),
        },
      ]} />

      {resultado.advertencias.length > 0 && (
        <div className="callout-banner is-warning grid gap-1.5" role="note">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle aria-hidden="true" size={16} /> Qué se compara</span>
          <ul className="m-0 grid gap-1 ps-5 text-sm">
            <li>{COMO_SE_COMPARA}</li>
            {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      <section aria-labelledby="fechas-cese-cuenta" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="fechas-cese-cuenta" className="m-0 subtitulo text-slate-900">
            La cuenta del cese el {formatIsoDate(fecha.fecha_cese)}, con alta en {formatPeriodo(fecha.periodo_alta)}
          </h3>
          <span className="no-print flex gap-1.5">
            <button type="button" className="boton-chico is-icono" aria-label="La fecha anterior" disabled={leida === 0} onClick={() => setLeida(leida - 1)}><ArrowLeft aria-hidden="true" size={15} /></button>
            <button type="button" className="boton-chico is-icono" aria-label="La fecha siguiente" disabled={leida === resultado.fechas.length - 1} onClick={() => setLeida(leida + 1)}><ArrowRight aria-hidden="true" size={15} /></button>
          </span>
        </div>
        <StepTraceList key={fecha.fecha_cese} steps={fecha.trazabilidad} label={`Pasos con el cese el ${formatIsoDate(fecha.fecha_cese)}`} />
        <CriteriosAplicados criterios={resultado.criterios} />
      </section>
    </div>
  )
}

/**
 * «¿Conviene cesar otro mes?» en el resultado del haber (T-99, DESIGN.md §21.1v): la API recalcula el haber con el cese
 * el último día de cada uno de los 12 meses que terminan en el del cese cargado y marca la que más paga. La pantalla solo
 * muestra lo que devuelve. En el modo simulación, con rentas de autónomos o en un régimen especial, la sección no aparece.
 */
export function FechasDeCeseSection({ request }: { request?: Request }) {
  const [estado, setEstado] = useState<{ fase: 'listo' | 'calculando' } | { fase: 'hecho'; resultado: FechasDeCese } | { fase: 'error'; mensaje: string }>({ fase: 'listo' })
  const firma = JSON.stringify(request ?? null)
  const [firmaCalculada, setFirmaCalculada] = useState(firma)
  if (firma !== firmaCalculada) {
    setFirmaCalculada(firma)
    setEstado({ fase: 'listo' })
  }
  if (!admiteFechasDeCese(request)) return null

  async function comparar() {
    if (estado.fase === 'calculando' || !admiteFechasDeCese(request)) return
    setEstado({ fase: 'calculando' })
    try {
      const respuesta = await compararFechasDeCese(request)
      setEstado('resultado' in respuesta && respuesta.resultado
        ? { fase: 'hecho', resultado: respuesta.resultado }
        : { fase: 'error', mensaje: respuesta.error ?? 'No llegó la comparación. Probá de nuevo.' })
    } catch {
      setEstado({ fase: 'error', mensaje: 'No pudimos comunicarnos con el servidor de cálculo. Probá de nuevo en un momento.' })
    }
  }

  return (
    <section id="fechas-cese-section" aria-labelledby="fechas-cese-heading" className={`surface ${estado.fase === 'hecho' ? '' : 'no-print'} grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16`}>
      <div className={estado.fase === 'hecho' ? 'sr-only' : 'flex items-center gap-2.5'}>
        <span className="surface-icon"><CalendarClock aria-hidden="true" size={18} strokeWidth={1.75} /></span>
        <h2 id="fechas-cese-heading" className="surface-heading m-0">¿Conviene cesar otro mes?</h2>
      </div>
      {estado.fase !== 'hecho' && <p className="m-0 text-sm text-slate-700 prose-measure">{COMO_SE_COMPARA}</p>}
      {estado.fase !== 'hecho' && (
        <div className="flex flex-wrap items-center gap-3 no-print">
          <button type="button" onClick={() => void comparar()} aria-disabled={estado.fase === 'calculando'}
            className="boton-principal">
            <CalendarClock aria-hidden="true" size={16} />
            {estado.fase === 'calculando' ? 'Comparando fechas…' : 'Comparar fechas de cese'}
          </button>
          {estado.fase === 'error' && <p role="alert" className="m-0 text-sm text-danger">{estado.mensaje}</p>}
        </div>
      )}
      {estado.fase === 'hecho' && <Resultado resultado={estado.resultado} />}
    </section>
  )
}
