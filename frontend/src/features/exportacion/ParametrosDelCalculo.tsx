import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { formatEnMoneda, formatOriginales, formatPesosExacto } from '../../lib/monedas'
import { parametrosDe, type Parametros } from './parametros'

function Tabla({ nombre, columnas, filas }: Parametros['tablas'][number]) {
  return (
    <div className="data-table-wrap print-scroll">
      <table className="data-table parametros-tabla">
        <caption>{nombre}</caption>
        <thead><tr>{columnas.map((columna) => <th key={columna} scope="col">{columna}</th>)}</tr></thead>
        <tbody>{filas.map((fila, i) => <tr key={i}>{fila.map((celda, j) => <td key={j}>{celda}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** Con qué datos se pidió el cálculo, enteros, también los que no cambian el resultado (E3-07, B19). */
export function ParametrosDelCalculo({ parametros: { datos, tablas }, titulo, id }: { parametros: Parametros; titulo: string; id: string }) {
  if (datos.length + tablas.length === 0) return null
  return (
    <section className="surface parametros grid min-w-0 gap-3 p-4 sm:p-6" aria-labelledby={id}>
      <h3 id={id} className="surface-heading m-0">{titulo}</h3>
      {datos.length > 0 && (
        <dl>{datos.map(({ nombre, valor }) => <div key={nombre}><dt>{nombre}</dt><dd>{valor}</dd></div>)}</dl>
      )}
      {tablas.map((tabla) => <Tabla key={tabla.nombre} {...tabla} />)}
    </section>
  )
}

type Mes = NonNullable<InitialCalculation['result']['detalle_promedio']>['meses'][number]

function observacion(mes: Mes) {
  return [
    ...(mes.sac ? [`sin el SAC (${mes.originales?.filter(({ sac }) => sac).map(({ sac, moneda }) => formatEnMoneda(sac!, moneda)).join(' + ') || formatPesos(mes.sac)})`] : []),
    ...(mes.topeada && mes.tope ? [`base máxima del mes (${formatPesos(mes.tope)})`] : []),
    ...(mes.excedente_descontado ? [`excedente por la renta de autónomo (${formatPesos(mes.excedente_descontado)})`] : []),
    ...(mes.actualizada_sin_tope ? [`base máxima del cese (sin ella, ${formatPesos(mes.actualizada_sin_tope)})`] : []),
  ].join('; ')
}

/**
 * Las remuneraciones del promedio, mes por mes, para rehacer la cuenta con el papel en la mano. Un resultado viejo no
 * trae el detalle: se imprimen las que se cargaron, y se dice.
 */
export function RemuneracionesDelPromedio({ detalle, solicitud }: {
  detalle: InitialCalculation['result']['detalle_promedio']
  solicitud: unknown
}) {
  if (!detalle) {
    const remuneraciones = (solicitud as { remuneraciones?: unknown[] } | undefined)?.remuneraciones
    if (!remuneraciones?.length) return null
    return <ParametrosDelCalculo id="entrega-remuneraciones" titulo="Remuneraciones cargadas" parametros={parametrosDe({ remuneraciones })} />
  }
  return (
    <section className="surface parametros grid min-w-0 gap-3 p-4 sm:p-6" aria-labelledby="entrega-remuneraciones">
      <h3 id="entrega-remuneraciones" className="surface-heading m-0">Remuneraciones del promedio, de {formatPeriodo(detalle.desde)} a {formatPeriodo(detalle.hasta)}</h3>
      <div className="data-table-wrap print-scroll">
        <table className="data-table parametros-tabla" aria-labelledby="entrega-remuneraciones">
          <thead><tr>
            <th scope="col">Mes</th>
            {['Remuneración', 'Se toma', 'Coeficiente', 'Actualizada'].map((columna) => <th key={columna} scope="col" className="es-numero">{columna}</th>)}
            <th scope="col">Qué se descontó</th>
          </tr></thead>
          <tbody>
            {detalle.meses.map((mes) => (
              <tr key={mes.periodo}>
                <th scope="row" className="tabular-amount">{formatPeriodo(mes.periodo)}</th>
                <td className="es-numero">{mes.originales ? formatOriginales(mes.originales) : mes.remuneracion ? formatPesos(mes.remuneracion) : 'Sin remuneración'}</td>
                <td className="es-numero">{mes.tomada_exacta ? formatPesosExacto(mes.tomada_exacta) : mes.tomada && formatPesos(mes.tomada)}</td>
                <td className="es-numero">{mes.coeficiente && formatDecimal(mes.coeficiente)}</td>
                <td className="es-numero">{mes.actualizada && formatPesos(mes.actualizada)}</td>
                <td>{observacion(mes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={4}>Promedio de {detalle.meses_computados} meses</th><td className="es-numero">{formatPesos(detalle.promedio)}</td><td /></tr></tfoot>
        </table>
      </div>
      {detalle.meses.some(({ originales }) => originales) && (
        <p className="m-0 text-sm text-slate-700">
          Lo que se cargó en una moneda anterior se pasó a pesos con la paridad de cada cambio, sin redondear. Las normas están en la trazabilidad.
        </p>
      )}
    </section>
  )
}
