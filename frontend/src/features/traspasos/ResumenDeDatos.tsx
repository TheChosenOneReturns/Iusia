import { ArrowUpRight, History, ListChecks } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { Dialogo } from '../../components/ui/Dialogo'
import { StatusPill } from '../../components/ui/StatusPill'
import { useCaseStore } from '../../lib/caso/caseStore'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import type { OrigenBase } from '../../lib/caso/estadoBase'
import { formatPeriodo } from '../../lib/format'
import type { LiquidationDraft } from '../liquidacion/liquidationDraft'
import { textoProcedencia } from '../liquidacion/procedenciaCobros'
import { estadoDelCotejo, revisarCobros } from './datos'
import { destinos, maxPorDestino, type Destino, type Registro } from './registro'

type Props = {
  registros: Registro[]
  periodo?: string
  origen?: OrigenBase
  haber?: string
  liquidacion?: LiquidationDraft
  comparacion?: { fuente: string; estimar: boolean; haberes: ReturnType<typeof revisarCobros>; simulado: boolean; version?: string }
  destino: Destino
}

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' })
const etiquetas = { confirmados: 'Confirmado', estimados: 'Estimado', informados: 'Informado', pendientes: 'Pendiente' }

function Historial({ registros }: { registros: Registro[] }) {
  if (!registros.length) return <p className="m-0">Todavía no hay traspasos registrados en el caso.</p>
  return <div className="grid gap-2">
    <strong className="flex items-center gap-2"><History size={16} aria-hidden="true" /> Traspasos del caso</strong>
    <ol className="m-0 grid max-h-60 list-none gap-3 overflow-auto p-0" aria-label="Traspasos del caso">
      {registros.map((r, i) => <li key={i} className="grid gap-0.5">
        <span className="font-medium text-slate-900">{r.origen} → {destinos[r.destino]}</span>
        <span className="tabular-amount">{r.detalle}</span>
        <span className="text-xs text-slate-600">
          <time dateTime={r.fecha}>{fecha.format(new Date(r.fecha))}</time>
          {r.versionCaso !== undefined && ' · Caso guardado v' + r.versionCaso}
          {r.versionDatos ? ' · Datos ' + r.versionDatos : ' · Sin versión de datos registrada'}
        </span>
      </li>)}
    </ol>
    <span className="text-xs text-slate-600">Hasta {maxPorDestino} traspasos recientes por destino. Las ediciones posteriores se ven en los datos actuales.</span>
  </div>
}

/** Resumen del borrador en revisión, separado de la constancia del cálculo emitido. */
export function ResumenDeDatos({ destino, registros, haber, periodo, origen, liquidacion, comparacion }: Props) {
  const store = useCaseStore()
  const [abierto, abrir] = useState(false)
  const cotejo = estadoDelCotejo(store)
  const movilidad = destino === 'movilidad'
  const estimar = comparacion?.estimar
  const cobros = useMemo(() => comparacion?.haberes ?? revisarCobros(liquidacion, false), [comparacion?.haberes, liquidacion])
  const { confirmados, estimados, informados, pendientes } = cobros.totales
  const sinBase = !contractMonth.safeParse(periodo).success || (!comparacion && !contractMoney.safeParse(haber).success)
  const sinCobros = !movilidad && !estimar && !cobros.detalle.length
  const revisar = sinBase || sinCobros || cotejo?.pendiente || (!estimar && (pendientes || cobros.huecos.length))
  // Con el formulario vacío todavía no hay datos que revisar: un aviso ahí solo asusta.
  if (sinBase && !periodo && !haber && !registros.length && !cobros.detalle.length && !cotejo) return null
  const tituloBase = comparacion?.fuente ?? (origen?.modificado ? 'Base editada a mano' : origen?.etiqueta ?? 'Base sin origen registrado')
  const version = comparacion?.version ?? origen?.versionDatos
  return (
    <>
      <button type="button" className="surface datos-del-calculo no-print" aria-haspopup="dialog" onClick={() => abrir(true)}>
        <ListChecks aria-hidden="true" size={19} className="shrink-0 text-slate-700" />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <strong className="text-slate-950">Datos del cálculo</strong>
          <span>{sinBase ? 'Base pendiente' : tituloBase}
            {!movilidad && (estimar ? ' · Estimación legal' : cobros.detalle.length === 1 ? ' · 1 cobro' : ' · ' + cobros.detalle.length + ' cobros')}
          </span>
          {Boolean(revisar) && <StatusPill tone="warning">Por revisar</StatusPill>}
        </span>
        <ArrowUpRight aria-hidden="true" size={17} className="datos-del-calculo-ir" />
      </button>
      {abierto && <Dialogo id="datos-del-calculo" ancho onClose={() => abrir(false)}>{(cerrar) => <div className="grid min-w-0 gap-4 text-sm text-slate-700 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="datos-del-calculo-titulo" className="surface-heading m-0">Datos del cálculo</h2>
          <button type="button" className="boton-chico" onClick={cerrar}>Cerrar</button>
        </div>
        <p id="datos-del-calculo-detalle" className="m-0">De dónde salen la base y los cobros que usa esta pantalla.</p>
        <div className="grid gap-1">
          <strong className="text-slate-950">Base actual</strong>
          <p className="m-0">{sinBase ? 'Revisá la base y el período de alta.' : tituloBase + ' · ' + formatPeriodo(periodo ?? '')}
            {origen?.modificado && ' · Antes de la edición, ' + origen.etiqueta}
            {version && ' · Datos de origen ' + version}
            {comparacion?.simulado && ' · Promedio simulado'}
          </p>
          {cotejo && <p className="m-0">
            <ShellLink to="/conciliacion" className="font-semibold underline">Cotejo con ANSES</ShellLink> · {cotejo.texto}.
            {' '}La decisión del caso no reemplaza la base de este cálculo.
          </p>}
        </div>
        {!movilidad && <div className="grid gap-2">
          <strong className="text-slate-950">Haberes percibidos</strong>
          {estimar ? <p className="m-0">Iusia estima lo cobrado con la movilidad legal. Los cobros de Liquidación quedan fuera por la opción elegida.</p>
            : sinCobros ? <p className="m-0">Faltan los cobros mensuales de Liquidación.</p>
              : <>
                <div className="flex flex-wrap gap-2">
                  <StatusPill tone="positive">Confirmados · {confirmados}</StatusPill>
                  <StatusPill tone="prescribed">Informados · {informados}</StatusPill>
                  <StatusPill tone="prescribed">Estimados · {estimados}</StatusPill>
                  <StatusPill tone={pendientes ? 'warning' : 'prescribed'}>Pendientes · {pendientes}</StatusPill>
                </div>
                {cobros.huecos.length > 0 && <p className="callout-banner is-warning m-0">Meses sin cobro entre las filas · {cobros.huecos.join(' · ')}</p>}
                {pendientes > 0 && <p className="m-0">Corregí las filas pendientes en Liquidación para usar esta serie.</p>}
                <ul className="m-0 grid max-h-48 list-none gap-1 overflow-auto p-0" aria-label="Origen de cada cobro">
                  {cobros.detalle.map(({ fila, tipo }, i) => <li key={i} className="tabular-amount">
                    <strong>{fila.periodo ? formatPeriodo(fila.periodo) : 'Fila ' + (i + 1)}</strong>
                    {' · ' + etiquetas[tipo] + ' · ' + textoProcedencia(fila.procedencia)}
                    {fila.procedencia?.versionDatos && ' · Datos ' + fila.procedencia.versionDatos}
                  </li>)}
                </ul>
              </>}
        </div>}
        <div className="grid gap-1">
          <strong className="text-slate-950">Qué queda fuera</strong>
          <p className="m-0">{movilidad
            ? 'Los cobros, descuentos y pagos a cuenta quedan en Liquidación. La proyección parte del haber y el período de base.'
            : comparacion
              ? 'Del libro de cobros solo se admiten el mes y el haber ordinario. Suplementos, bonos y pagos a cuenta se tratan en Liquidación.'
              : 'Los conceptos excluidos al revisar recibos no integran el haber ordinario. Suplementos y bonos solo se envían si se activa su columna.'}
            {cotejo && ' El detalle del beneficio sirve para cotejar la base y no se envía al motor de esta pantalla.'}
          </p>
        </div>
        <Historial registros={registros} />
      </div>}</Dialogo>}
    </>
  )
}
