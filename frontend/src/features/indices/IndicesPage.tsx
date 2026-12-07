import { useEffect, useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, TrendingUp } from 'lucide-react'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { PageHeader } from '../../components/ui/PageHeader'
import { formatDecimal, formatPeriodo } from '../../lib/format'

type Serie = components['schemas']['SerieIndice']
type SerieDeIndice = components['schemas']['SerieDeIndice']
type Punto = SerieDeIndice['puntos'][number]

/** Las series que el motor usa y para qué; `salarios_indec` todavía no está cargada (responde 404). */
const series: { serie: Serie; nombre: string; usa: string }[] = [
  { serie: 'ipc', nombre: 'IPC', usa: 'La movilidad mensual del DNU 274/2024 y la fórmula de la Ley 27.426.' },
  { serie: 'ripte', nombre: 'RIPTE', usa: 'Las fórmulas de las Leyes 27.426 y 27.609.' },
  { serie: 'tasa_pasiva_bcra', nombre: 'Tasa pasiva', usa: 'Los intereses de las sentencias, desde el último día de cada mes.' },
  { serie: 'isbic', nombre: 'ISBIC', usa: 'La actualización judicial de las remuneraciones (Elliff, Blanco).' },
]

const RANGOS = [
  { meses: 12, etiqueta: '12 meses' },
  { meses: 24, etiqueta: '24 meses' },
  { meses: 60, etiqueta: '5 años' },
  { meses: 0, etiqueta: 'Toda la serie' },
] as const
const VISIBLES = 12

async function pedirSerie(serie: Serie, signal: AbortSignal) {
  const { data, error } = await apiClient.GET('/v1/indices/{serie}', { params: { path: { serie } }, signal })
  if (!data) throw new Error(error?.mensaje ?? 'El servidor no devolvió la serie.')
  return data
}

/** Dibuja los valores que devolvió la API en coordenadas de la pantalla. No calcula nada: solo los ubica. */
function Grafico({ puntos, nombre }: { puntos: Punto[]; nombre: string }) {
  const ancho = 640
  const alto = 160
  const valores = puntos.map((punto) => Number(punto.valor))
  const minimo = Math.min(...valores)
  const maximo = Math.max(...valores)
  const escala = maximo - minimo || 1
  const linea = valores
    .map((valor, i) => `${((i / Math.max(valores.length - 1, 1)) * ancho).toFixed(1)},${(alto - 8 - ((valor - minimo) / escala) * (alto - 16)).toFixed(1)}`)
    .join(' ')
  return (
    <figure className="indices-grafico m-0" aria-label={`${nombre}: de ${formatPeriodo(puntos[0].periodo)} a ${formatPeriodo(puntos.at(-1)!.periodo)}`}>
      <svg viewBox={`0 0 ${ancho} ${alto}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <polyline points={`0,${alto} ${linea} ${ancho},${alto}`} className="indices-grafico-area" />
        <polyline points={linea} className="indices-grafico-linea" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="indices-grafico-pie">
        <span>{formatPeriodo(puntos[0].periodo)}</span>
        <span>{formatPeriodo(puntos.at(-1)!.periodo)}</span>
      </figcaption>
    </figure>
  )
}

/**
 * Índices oficiales (DESIGN.md §11.14): las series con que calcula el motor, con su fuente, para explicar de dónde
 * sale un coeficiente. Muestra los valores y las variaciones tal como los devuelve `GET /v1/indices/{serie}`.
 */
export function IndicesPage() {
  const [serie, setSerie] = useState<Serie>('ipc')
  const [meses, setMeses] = useState<number>(24)
  const [todas, setTodas] = useState(false)
  const grupo = useId()

  useEffect(() => setTodas(false), [serie, meses])

  const consulta = useQuery({
    queryKey: ['indice', serie],
    queryFn: ({ signal }) => pedirSerie(serie, signal),
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const elegida = series.find((item) => item.serie === serie)!
  const datos = consulta.data
  const enRango = useMemo(() => (datos ? (meses ? datos.puntos.slice(-meses) : datos.puntos) : []), [datos, meses])
  const filas = useMemo(() => [...enRango].reverse(), [enRango])
  const ultimo = datos?.puntos.at(-1)
  const visibles = todas ? filas : filas.slice(0, VISIBLES)

  return (
    <div className="indices grid min-w-0 gap-6">
      <PageHeader icon={TrendingUp} title="Índices oficiales" vineta="abaco">
        Las series con que calcula Iusia, con su fuente: para explicar de dónde sale un coeficiente o una movilidad.
      </PageHeader>

      <div className="indices-controles">
        <div role="group" aria-labelledby={`${grupo}-serie`} className="segmented-group indices-series">
          <span id={`${grupo}-serie`} className="visually-hidden">Serie</span>
          {series.map((item) => (
            <button key={item.serie} type="button" aria-pressed={serie === item.serie} className="segmented-btn"
              onClick={() => setSerie(item.serie)}>
              {item.nombre}
            </button>
          ))}
        </div>
        <label className="indices-rango">
          <span className="text-sm font-semibold text-slate-800">Período</span>
          <select value={meses} onChange={(event) => setMeses(Number(event.target.value))} className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base">
            {RANGOS.map((rango) => <option key={rango.meses} value={rango.meses}>{rango.etiqueta}</option>)}
          </select>
        </label>
      </div>

      {consulta.isPending && <p role="status" className="m-0 text-slate-700">Leyendo la serie…</p>}
      {consulta.isError && <p role="alert" className="callout-banner is-danger m-0">{consulta.error.message}</p>}

      {datos && ultimo && (
        <>
          <section aria-labelledby="indices-resumen" className="surface indices-resumen">
            <div className="grid gap-1">
              <h2 id="indices-resumen" className="surface-heading m-0">{datos.descripcion}</h2>
              <p className="m-0 text-sm text-slate-700">{elegida.usa}</p>
            </div>
            <dl className="indices-datos m-0">
              <div><dt>Último dato</dt><dd><span className="tabular-amount">{formatDecimal(ultimo.valor)}</span> <span className="text-sm text-slate-600">· {formatPeriodo(ultimo.periodo)}</span></dd></div>
              {ultimo.variacion_mensual && <div><dt>Variación del mes</dt><dd className="tabular-amount">{formatDecimal(ultimo.variacion_mensual)} %</dd></div>}
              <div><dt>Cobertura</dt><dd>{formatPeriodo(datos.puntos[0].periodo)} a {formatPeriodo(ultimo.periodo)}</dd></div>
              <div><dt>Unidad</dt><dd>{datos.unidad}</dd></div>
              <div className="indices-fuente">
                <dt>Fuente</dt>
                <dd>
                  {datos.fuente_url
                    ? <a href={datos.fuente_url} target="_blank" rel="noreferrer" className="text-link underline">{datos.fuente}<ExternalLink aria-hidden="true" size={13} className="ms-1 inline align-baseline" /></a>
                    : datos.fuente}
                </dd>
              </div>
            </dl>
            {enRango.length > 1 && <Grafico key={`${serie}-${meses}`} puntos={enRango} nombre={elegida.nombre} />}
          </section>

          <section aria-labelledby="indices-tabla" className="surface grid gap-3 p-4 sm:p-6">
            <h2 id="indices-tabla" className="surface-heading m-0">Mes por mes</h2>
            <div className="data-table-wrap">
              <table className="data-table indices-tabla" aria-labelledby="indices-tabla">
                <thead>
                  <tr>
                    <th scope="col">Período</th>
                    <th scope="col" className="text-right">Valor</th>
                    <th scope="col" className="text-right">Variación mensual</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((punto) => (
                    <tr key={punto.periodo}>
                      <th scope="row">{formatPeriodo(punto.periodo)}</th>
                      <td className="text-right tabular-amount">{formatDecimal(punto.valor)}</td>
                      <td className="text-right tabular-amount">{punto.variacion_mensual ? `${formatDecimal(punto.variacion_mensual)} %` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filas.length > VISIBLES && (
              <button type="button" className="inicio-secundario justify-self-start" aria-expanded={todas} onClick={() => setTodas(!todas)}>
                {todas ? 'Ver los últimos 12 meses' : `Ver los ${filas.length} meses`}
              </button>
            )}
          </section>
        </>
      )}
    </div>
  )
}
