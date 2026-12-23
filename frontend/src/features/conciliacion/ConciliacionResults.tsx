import '../../styles/conciliacion.css'
import { CheckCircle2, CircleDashed, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Marcado } from '../../components/ui/Marcado'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { formatOriginales, formatPesosExacto } from '../../lib/monedas'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import {
  etiquetaDeCausa, grupoDe, gruposDeCausas, textoDeProcedencia, tiposDelMes,
  type CampoDelDetalle, type Causa, type ConciliacionResultado, type DetalleBorrador, type MesConciliado,
} from './conciliacionDraft'

type Concepto = ConciliacionResultado['conceptos'][number]

const esCero = (valor: string) => !/[1-9]/.test(valor)
/** «+» o «−» como llega de la API; cero, sin signo. Solo da formato. */
const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)
const MESES_A_LA_VISTA = 24

function valorDe(valor: string | undefined, unidad: Concepto['unidad']) {
  if (valor === undefined) return '—'
  return unidad === 'pesos' ? formatPesos(valor)
    : unidad === 'anios' ? `${valor} ${/^-?1$/.test(valor) ? 'año' : 'años'}`
      : unidad === 'periodo' ? formatPeriodo(valor) : formatIsoDate(valor)
}

const estados = {
  coincide: <StatusPill tone="positive" icon={CheckCircle2}>Coincide</StatusPill>,
  difiere: <StatusPill tone="warning" icon={TriangleAlert}>Difiere</StatusPill>,
  sin_dato: <StatusPill tone="prescribed" icon={CircleDashed}>Sin dato</StatusPill>,
}

/** De dónde sale cada promedio: son tres datos distintos y no se reemplazan entre sí. */
function origenDelCalculado({ concepto, calculado }: Concepto, resultado: ConciliacionResultado) {
  if (calculado === undefined || !concepto.startsWith('promedio_')) return undefined
  return resultado.origen_promedio === 'simulado' ? 'Simulado: cargado a mano en el caso' : 'Reconstruido con las remuneraciones del caso'
}

function Conceptos({ resultado, procedencias }: { resultado: ConciliacionResultado; procedencias?: DetalleBorrador['procedencias'] }) {
  const sinDato = resultado.conceptos.filter(({ estado, informado }) => estado === 'sin_dato' && informado === undefined)
  return (
    <section aria-labelledby="conciliacion-conceptos" className="surface table-card grid gap-3 p-4 sm:p-6">
      <h2 id="conciliacion-conceptos" className="surface-heading m-0">Dato por dato</h2>
      <DataTableRegion labelledBy="conciliacion-conceptos">
        <table className="data-table is-stackable conciliacion-datos">
          <caption className="sr-only">Cada dato del documento junto al de Iusia. La diferencia es Iusia menos el documento.</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Dato</th>
              <th scope="col" className="text-end">Documento de ANSES</th>
              <th scope="col" className="text-end">Iusia</th>
              <th scope="col" className="text-end">Diferencia</th>
              <th scope="col" className="text-start">Estado</th>
            </tr>
          </thead>
          <tbody>
            {resultado.conceptos.map((concepto) => {
              const { nombre, unidad, informado, calculado, diferencia, estado } = concepto
              const origen = origenDelCalculado(concepto, resultado)
              return (
                <tr key={concepto.concepto}>
                  <th scope="row" className="text-start">{nombre}</th>
                  <td className="tabular-amount text-end" data-label="Documento">
                    <span className="conciliacion-valor">
                      {valorDe(informado, unidad)}
                      {informado !== undefined && procedencias && (
                        <small>{textoDeProcedencia(procedencias[concepto.concepto as CampoDelDetalle])}</small>
                      )}
                    </span>
                  </td>
                  <td className="tabular-amount text-end" data-label="Iusia">
                    <span className="conciliacion-valor">{valorDe(calculado, unidad)}{origen && <small>{origen}</small>}</span>
                  </td>
                  <td className="tabular-amount text-end font-semibold" data-label="Diferencia">
                    {diferencia === undefined ? '—' : concepto.concepto === 'haber_inicial' && estado === 'difiere' && !esCero(diferencia)
                      // La diferencia que importa, encerrada a mano.
                      ? <Marcado forma="rodea" clave="conciliacion" espera={300}>{conSigno(diferencia)}</Marcado>
                      : unidad === 'pesos' ? conSigno(diferencia)
                      : `${diferencia.startsWith('-') || esCero(diferencia) ? '' : '+'}${valorDe(diferencia, unidad)}`}
                  </td>
                  <td data-label="Estado">{estados[estado]}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </DataTableRegion>
      {sinDato.length > 0 && (
        <p className="m-0 text-sm text-slate-700">
          <strong>Sin conciliar:</strong> el documento no informa: {sinDato.map(({ nombre }) => nombre).join(', ')}. Esa parte no se comparó.
        </p>
      )}
    </section>
  )
}

/** El ancho de cada barra es la proporción de su importe sobre el mayor: solo ubica importes que dio la API. */
const anchoDeBarra = (importe: string, mayor: number) =>
  mayor > 0 ? `${Math.max(2, Math.round((Math.abs(Number(importe)) / mayor) * 100))}%` : '0%'

function Causas({ explicacion, onVerMeses }: {
  explicacion: NonNullable<ConciliacionResultado['explicacion']>
  onVerMeses: (causa: Causa) => void
}) {
  const { causas, sin_explicar: sinExplicar, notas } = explicacion
  const quedaAlgo = !esCero(sinExplicar)
  const mayor = Math.max(0, ...causas.map(({ importe }) => Math.abs(Number(importe))), Math.abs(Number(sinExplicar)))
  return (
    <section aria-labelledby="conciliacion-causas" className="surface grid gap-3 p-4 sm:p-6">
      <div className="grid gap-1">
        <h2 id="conciliacion-causas" className="surface-heading m-0">De dónde sale la diferencia</h2>
        <p className="m-0 text-sm text-slate-700">
          Cuánto mueve el haber cada dato, al cambiar de a uno los del documento por los del caso. En este orden, suman la diferencia.
        </p>
      </div>
      <ol className="conciliacion-causas">
        {causas.map(({ causa, nombre, importe, detalle, periodos }) => (
          <li key={nombre} className="conciliacion-causa" data-negativo={importe.startsWith('-') || undefined}>
            <span className="conciliacion-causa-nombre">{nombre}</span>
            <strong className="tabular-amount conciliacion-causa-importe">{conSigno(importe)}</strong>
            <span className="conciliacion-barra" aria-hidden="true"><span style={{ inlineSize: anchoDeBarra(importe, mayor) }} /></span>
            <span className="conciliacion-causa-detalle">
              {detalle}
              {periodos && causa !== 'redondeo' && (
                <button type="button" className="no-print conciliacion-ver" onClick={() => onVerMeses(causa)}>
                  Ver {periodos.length === 1 ? 'el mes' : `los ${periodos.length} meses`}
                </button>
              )}
            </span>
          </li>
        ))}
        {quedaAlgo && (
          <li className="conciliacion-causa is-sin-explicar" data-negativo={sinExplicar.startsWith('-') || undefined}>
            <span className="conciliacion-causa-nombre">Sin explicar</span>
            <strong className="tabular-amount conciliacion-causa-importe">{conSigno(sinExplicar)}</strong>
            <span className="conciliacion-barra" aria-hidden="true"><span style={{ inlineSize: anchoDeBarra(sinExplicar, mayor) }} /></span>
            <span className="conciliacion-causa-detalle">
              El haber del documento no sale de sus propios datos con la fórmula de la ley, o le falta algún dato.
            </span>
          </li>
        )}
      </ol>
      {!causas.length && !quedaAlgo && <p className="m-0 text-sm text-slate-700">No hay ninguna: los datos comparados dan el mismo haber.</p>}
      {notas.length > 0 && <ul className="m-0 grid list-disc gap-1 ps-5 text-sm text-slate-700">{notas.map((nota) => <li key={nota}>{nota}</li>)}</ul>}
    </section>
  )
}

const dato = (valor: string | undefined, formato: (texto: string) => string) => (valor === undefined ? '—' : formato(valor))

/** `oculta`: no pasa el filtro o queda más abajo. En el papel van todas. */
function Fila({ mes, oculta }: { mes: MesConciliado; oculta: boolean }) {
  const { informado, calculado, causa, detalle, diferencia } = mes
  return (
    <tr className={oculta ? 'conciliacion-solo-papel' : undefined} aria-hidden={oculta || undefined}>
      <th scope="row" className="tabular-amount whitespace-nowrap text-start">
        {formatPeriodo(mes.periodo)}
        {mes.tipo === 'autonomo' && <span className="block text-xs font-normal">{tiposDelMes.autonomo}</span>}
      </th>
      <td data-stack="block" className="conciliacion-motivo">
        {causa ? <><StatusPill tone="warning">{etiquetaDeCausa[causa] ?? 'Difiere'}</StatusPill> <span>{detalle}</span></>
          : <StatusPill tone="positive" icon={CheckCircle2}>Coincide</StatusPill>}
      </td>
      <td className="tabular-amount text-end font-semibold" data-label="Diferencia">{dato(diferencia, conSigno)}</td>
      <td className="tabular-amount text-end" data-label="Remuneración en el documento">{dato(informado?.remuneracion, formatPesos)}</td>
      <td className="tabular-amount text-end" data-label="Coeficiente en el documento">{dato(informado?.coeficiente, formatDecimal)}</td>
      <td className="tabular-amount text-end" data-label="Actualizada en el documento">{dato(informado?.actualizada, formatPesos)}</td>
      <td className="tabular-amount text-end conciliacion-iusia" data-label="Remuneración en Iusia">
        {calculado?.originales
          ? <>{formatPesosExacto(calculado.tomada_exacta!)}<small className="block">{formatOriginales(calculado.originales)}</small></>
          : dato(calculado?.tomada ?? calculado?.remuneracion, formatPesos)}
      </td>
      <td className="tabular-amount text-end conciliacion-iusia" data-label="Coeficiente en Iusia">{dato(calculado?.coeficiente, formatDecimal)}</td>
      <td className="tabular-amount text-end conciliacion-iusia" data-label="Actualizada en Iusia">{dato(calculado?.actualizada, formatPesos)}</td>
    </tr>
  )
}

function Meses({ meses, resumen, filtro, onFiltro }: {
  meses: readonly MesConciliado[]
  resumen: NonNullable<ConciliacionResultado['resumen_meses']>
  filtro: string
  onFiltro: (filtro: string) => void
}) {
  const [densidad, setDensidad] = usePersistentDensity()
  const [todos, setTodos] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const distintos = meses.filter(({ estado }) => estado !== 'coincide')
  const filtros = [
    { id: 'todos', label: 'Todos', count: meses.length },
    ...(distintos.length ? [{ id: 'distintos', label: 'Con diferencia', count: distintos.length }] : []),
    ...gruposDeCausas.flatMap(({ id, nombre }) => {
      const count = distintos.filter(({ causa }) => causa && grupoDe(causa) === id).length
      return count ? [{ id, label: nombre, count }] : []
    }),
  ]
  const activo = filtros.some(({ id }) => id === filtro) ? filtro : 'todos'
  const buscado = busqueda.trim()
  const elegidos = meses.filter(({ estado, causa, periodo }) =>
    (activo === 'todos' || (activo === 'distintos' ? estado !== 'coincide' : causa && grupoDe(causa) === activo))
    && (!buscado || periodo.includes(buscado) || formatPeriodo(periodo).includes(buscado)))
  const vistos = new Set(todos ? elegidos : elegidos.slice(0, MESES_A_LA_VISTA))
  return (
    <section id="conciliacion-meses" aria-labelledby="conciliacion-meses-titulo" className="surface table-card conciliacion-hoja grid scroll-mt-16 gap-3 p-4 sm:p-6">
      <h2 id="conciliacion-meses-titulo" tabIndex={-1} className="surface-heading m-0">Mes por mes</h2>
      <p className="m-0 text-sm text-slate-700">
        {resumen.coinciden} {resumen.coinciden === 1 ? 'mes coincide' : 'meses coinciden'}, {resumen.difieren} {resumen.difieren === 1 ? 'difiere' : 'difieren'},{' '}
        {resumen.solo_en_el_documento} {resumen.solo_en_el_documento === 1 ? 'está' : 'están'} solo en el documento y{' '}
        {resumen.solo_en_el_caso} {resumen.solo_en_el_caso === 1 ? 'está' : 'están'} solo en el caso.
      </p>
      <DataTableControls summary={`${elegidos.length} de ${meses.length} meses`} filters={filtros} activeFilter={activo} onFilterChange={onFiltro}
        showPeriodSearch={meses.length > MESES_A_LA_VISTA} periodQuery={busqueda} onPeriodQueryChange={setBusqueda}
        density={densidad} onDensityChange={setDensidad} />
      <DataTableRegion labelledBy="conciliacion-meses-titulo" minWidth="78rem">
        <table className={`data-table is-stackable conciliacion-tabla ${densidad === 'compact' ? 'is-compact' : ''}`}>
          <caption className="sr-only">Cada mes en las dos cuentas. La diferencia es Iusia menos el documento.</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Mes</th>
              <th scope="col" className="text-start">Por qué</th>
              <th scope="col" className="text-end">Diferencia</th>
              <th scope="col" className="text-end">Remuneración<small>Documento</small></th>
              <th scope="col" className="text-end">Coeficiente<small>Documento</small></th>
              <th scope="col" className="text-end">Actualizada<small>Documento</small></th>
              <th scope="col" className="text-end conciliacion-iusia">Remuneración<small>Iusia</small></th>
              <th scope="col" className="text-end conciliacion-iusia">Coeficiente<small>Iusia</small></th>
              <th scope="col" className="text-end conciliacion-iusia">Actualizada<small>Iusia</small></th>
            </tr>
          </thead>
          <tbody>
            {meses.map((mes) => <Fila key={mes.tipo + mes.periodo} mes={mes} oculta={!vistos.has(mes)} />)}
            {!vistos.size && <tr className="no-print"><td colSpan={9} className="table-empty">Ningún mes con ese filtro.</td></tr>}
          </tbody>
        </table>
      </DataTableRegion>
      {elegidos.length > MESES_A_LA_VISTA && (
        <button type="button" className="no-print payment-ledger-toggle" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? `Mostrar solo los primeros ${MESES_A_LA_VISTA}` : `Mostrar los ${elegidos.length - MESES_A_LA_VISTA} meses restantes`}
        </button>
      )}
    </section>
  )
}

function Controles({ controles }: { controles: ConciliacionResultado['controles_del_documento'] }) {
  if (!controles.length) return null
  return (
    <section aria-labelledby="conciliacion-controles" className="surface grid gap-3 p-4 sm:p-6">
      <div className="grid gap-1">
        <h2 id="conciliacion-controles" className="surface-heading m-0">Los datos del documento, entre sí</h2>
        <p className="m-0 text-sm text-slate-700">Si algo no cierra, lo primero es revisar la carga: un dígito mal leído o una página que falta.</p>
      </div>
      <ul className="conciliacion-controles">
        {controles.map(({ nombre, coincide, detalle }) => (
          <li key={nombre} data-coincide={coincide}>
            {coincide ? <CheckCircle2 aria-hidden="true" size={17} /> : <TriangleAlert aria-hidden="true" size={17} />}
            <span><strong>{nombre}: {coincide ? 'sí' : 'no'}.</strong> {detalle}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** El resultado de comparar el detalle del beneficio con el caso (DESIGN.md §21.1aw). Todos los importes son de la API. */
export function ConciliacionResults({ resultado, procedencias, vigente, children }: {
  resultado: ConciliacionResultado
  /** De dónde salió cada dato del documento, si el formulario sigue siendo el que se comparó. */
  procedencias?: DetalleBorrador['procedencias']
  vigente: boolean
  /** La decisión del profesional: va después de los datos y antes de la auditoría. */
  children?: ReactNode
}) {
  const titulo = useRef<HTMLHeadingElement>(null)
  const { explicacion } = resultado
  const [filtro, setFiltro] = useState('distintos')
  useEffect(() => titulo.current?.focus(), [resultado])

  const diferencia = explicacion?.diferencia ?? resultado.conceptos.find(({ concepto }) => concepto === 'haber_inicial')?.diferencia
  const haberes = resultado.conceptos.find(({ concepto }) => concepto === 'haber_inicial')
  const veredicto = diferencia === undefined
    ? resultado.estado === 'coincide' ? 'Los datos comparados coinciden' : 'Hay datos que no coinciden'
    : esCero(diferencia) || haberes?.estado === 'coincide' ? 'El haber coincide'
      : diferencia.startsWith('-') ? 'Iusia calcula menos que lo que otorgó ANSES' : 'Iusia calcula más que lo que otorgó ANSES'

  function verMeses(causa: Causa) {
    setFiltro(grupoDe(causa) ?? 'distintos')
    document.getElementById('conciliacion-meses')?.scrollIntoView?.({ block: 'start' })
    document.getElementById('conciliacion-meses-titulo')?.focus({ preventScroll: true })
  }

  return (
    <div className="report-print grid min-w-0 gap-5">
      <section aria-labelledby="conciliacion-veredicto" className="surface overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={titulo} tabIndex={-1} id="conciliacion-veredicto" className="m-0 text-sm font-semibold text-white/90">{veredicto}</h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">Datos {formatPeriodo(resultado.version_datos)}</StatusPill>
              <StatusPill tone="ink">{resultado.origen_promedio === 'simulado' ? 'Promedio simulado' : 'Promedio reconstruido'}</StatusPill>
              {!vigente && <StatusPill tone="ink">Desactualizada</StatusPill>}
            </div>
          </div>
          {diferencia !== undefined && (
            <>
              <VerdictAmount amount={diferencia} source={resultado} />
              <p className="m-0 text-sm text-white/85 min-[44rem]:pe-40">
                Diferencia del haber por mes, al alta en {formatPeriodo(resultado.periodo_alta)}: lo que calcula Iusia menos lo que dice el documento.
              </p>
            </>
          )}
        </div>
        {haberes?.informado !== undefined && haberes.calculado !== undefined && (
          <dl className="verdict-kpis m-0 sm:grid-cols-3">
            <div className="verdict-kpi">
              <dt className="text-xs font-medium text-slate-600">Haber en el documento</dt>
              <dd className="m-0 text-lg"><MoneyDisplay amount={haberes.informado} /></dd>
            </div>
            <div className="verdict-kpi">
              <dt className="text-xs font-medium text-slate-600">Haber que calcula Iusia</dt>
              <dd className="m-0 text-lg"><MoneyDisplay amount={haberes.calculado} /></dd>
            </div>
            {explicacion && (
              <div className="verdict-kpi">
                <dt className="text-xs font-medium text-slate-600">Sin explicar</dt>
                <dd className="m-0 text-lg"><MoneyDisplay amount={explicacion.sin_explicar} /></dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {resultado.advertencias.length > 0 && (
        <div className="callout-banner is-warning m-0">
          <ul aria-label="Avisos" className="m-0 grid list-disc gap-1 ps-5 text-sm">
            {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}
      {explicacion && <Causas explicacion={explicacion} onVerMeses={verMeses} />}
      <Conceptos resultado={resultado} procedencias={procedencias} />
      {resultado.meses && resultado.resumen_meses && (
        <Meses meses={resultado.meses} resumen={resultado.resumen_meses} filtro={filtro} onFiltro={setFiltro} />
      )}
      <Controles controles={resultado.controles_del_documento} />
      {children}
      <section aria-labelledby="conciliacion-pasos" className="surface grid gap-4 p-4 sm:p-6">
        <h2 id="conciliacion-pasos" className="surface-heading m-0">Paso a paso</h2>
        {resultado.trazabilidad.length > 0 && <StepTraceList steps={resultado.trazabilidad} label="Del haber del documento al de Iusia" />}
        <CriteriosAplicados criterios={resultado.criterios} />
      </section>
    </div>
  )
}
